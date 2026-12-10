import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import app from "../app.js";
import Setting from "../models/Setting.js";
import User from "../models/User.js";
import Permission from "../models/Permission.js";
import RolePermission from "../models/RolePermission.js";
import ActivityLog from "../models/ActivityLog.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { sendMail } from "../utils/mailer.js";
import { getContactRecipient } from "../services/settings.service.js";
import { decryptSettingSecret, encryptSettingSecret } from "../utils/settingsEncryption.js";
import { smtpFixture } from "../test/smtpFixture.mjs";
import { Writable } from "node:stream";
import cloudinary from "../config/cloudinary.js";
import MediaAsset from "../models/MediaAsset.js";

const actorId = "000000000000000000000001";
let store = null;
let allowed;
let base;
let listener;
let smtp;
const entries = [];
const originals = Object.fromEntries(["JWT_SECRET", "SETTINGS_ENCRYPTION_KEY", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].map(key => [key, process.env[key]]));
const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const mocks = [];

before(async () => {
  process.env.JWT_SECRET = "settings-test-jwt-secret";
  process.env.SETTINGS_ENCRYPTION_KEY = "a".repeat(64);
  mocks.push(mock.method(Setting, "findById", id => {
    assert.equal(id, "application");
    return { select: () => ({ lean: async () => clone(store) }) };
  }));
  mocks.push(mock.method(Setting, "findOneAndUpdate", (filter, change, options) => ({ select: async () => {
    if (store && "version" in filter && store.version !== filter.version) return null;
    if (!store && !options.upsert) return null;
    const defaults = new Setting().toObject();
    store = { ...defaults, ...store, ...clone(change.$set), updatedAt: new Date().toISOString() };
    return clone(store);
  } })));
  mocks.push(mock.method(User, "findById", () => ({ select: async () => ({ role: actorId }) })));
  mocks.push(mock.method(Permission, "findOne", ({ name }) => ({ select: async () => ({ _id: name }) })));
  mocks.push(mock.method(RolePermission, "exists", async ({ permission }) => allowed.has(permission)));
  mocks.push(mock.method(ActivityLog, "create", async entry => { entries.push(entry); return entry; }));
  smtp = await smtpFixture();
  listener = app.listen(0, "127.0.0.1");
  await once(listener, "listening");
  base = `http://127.0.0.1:${listener.address().port}/api/admin/settings`;
});

beforeEach(() => {
  store = null;
  entries.length = 0;
  smtp.messages.length = 0;
  smtp.authentications.length = 0;
  allowed = new Set(Object.values(PERMISSIONS));
});

after(async () => {
  await new Promise(resolve => { listener.close(resolve); listener.closeAllConnections(); });
  await smtp.close();
  for (const method of mocks) method.mock.restore();
  for (const [key, value] of Object.entries(originals)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

function request(path = "", method = "GET", body, userId = actorId) {
  return fetch(base + path, { method, headers: { Authorization: `Bearer ${jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET)}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
const config = () => ({ enabled: true, host: "127.0.0.1", port: smtp.port, security: "none", authEnabled: true,
  username: "test-user", password: "test-password", fromName: "Repository Test", fromEmail: "sender@example.test",
  replyTo: "support@example.test", contactEmail: "enquiries@example.test", supportEmail: "support@example.test" });
async function save(configuration = config(), version = 0) {
  const response = await request("/smtp", "PATCH", { version, smtp: configuration });
  assert.equal(response.status, 200, await response.clone().text());
  return response;
}

test("settings require authentication and separate read/write permissions", async () => {
  assert.equal((await fetch(base)).status, 401);
  allowed.delete(PERMISSIONS.SETTINGS_VIEW);
  assert.equal((await request()).status, 403);
  allowed.add(PERMISSIONS.SETTINGS_VIEW);
  allowed.delete(PERMISSIONS.SETTINGS_MANAGE);
  assert.equal((await request("/smtp", "PATCH", { version: 0, smtp: {} })).status, 403);
  assert.equal((await request("/smtp/test", "POST", { to: "test@example.test" })).status, 403);
});

test("reading an unconfigured application returns disabled defaults without creating a document", async () => {
  const response = await request();
  const settings = await response.json();
  assert.equal(response.status, 200);
  assert.equal(settings.version, 0);
  assert.equal(settings.schemaVersion, 1);
  assert.equal(settings.smtp.enabled, false);
  assert.equal(settings.smtp.hasPassword, false);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(store, null);
});

test("SMTP saves encrypted credentials, returns no secret, and preserves blank-password edits", async () => {
  const response = await save();
  const settings = await response.json();
  assert.equal(settings.version, 1);
  assert.equal(settings.smtp.hasPassword, true);
  assert.equal(settings.updatedBy, actorId);
  assert.ok(store.smtp.passwordEncrypted.startsWith("v1:"));
  assert.equal(store.smtp.passwordEncrypted.includes("test-password"), false);
  assert.equal(JSON.stringify(settings).includes("passwordEncrypted"), false);
  assert.equal(JSON.stringify(settings).includes("test-password"), false);
  const secret = store.smtp.passwordEncrypted;
  store.futureSection = { preserve: true };
  await save({ fromName: "Updated sender", password: "" }, 1);
  assert.equal(store.smtp.passwordEncrypted, secret);
  assert.equal(store.smtp.fromName, "Updated sender");
  assert.deepEqual(store.futureSection, { preserve: true });
  const read = await (await request()).json();
  assert.equal(read.smtp.hasPassword, true);
  assert.equal(JSON.stringify(read).includes(secret), false);
  assert.equal(entries[0].requestBody.smtp.password, "[REDACTED]");
});

test("invalid fields and stale edits cannot overwrite the saved configuration", async () => {
  for (const body of [
    { version: 0, smtp: { enabled: "true" } }, { version: 0, smtp: { port: 0 } },
    { version: 0, smtp: { enabled: true } }, { version: 0, smtp: { passwordEncrypted: "injected" } },
    { version: 0, smtp: { fromEmail: "invalid" } }, { version: 0, smtp: { host: "smtp://example.test/path" } },
    { version: 0, smtp: { fromName: "Sender\r\nBcc: other@example.test" } },
    { version: 0, smtp: { password: "new", clearPassword: true } },
  ]) assert.equal((await request("/smtp", "PATCH", body)).status, 400);
  assert.equal(store, null);
  await save();
  assert.equal((await request("/smtp", "PATCH", { version: 0, smtp: { fromName: "Stale change" } })).status, 409);
  assert.equal(store.smtp.fromName, "Repository Test");
});

test("saved settings drive real SMTP test delivery and normal application mail", async () => {
  await save();
  const response = await request("/smtp/test", "POST", { to: "recipient@example.test" });
  assert.equal(response.status, 200, await response.clone().text());
  assert.match((await response.json()).message, /accepted/);
  assert.equal(smtp.messages.length, 1);
  assert.match(smtp.messages[0].from, /sender@example.test/);
  assert.match(smtp.messages[0].to, /recipient@example.test/);
  assert.match(smtp.messages[0].data, /SMTP configuration test/);
  assert.equal(smtp.authentications[0].password, "test-password");
  assert.equal(await sendMail({ to: "visitor@example.test", subject: "Application notification", text: "Example notice" }), true);
  assert.equal(smtp.messages.length, 2);
  assert.match(smtp.messages[1].data, /Reply-To: support@example.test/);
  assert.equal(await getContactRecipient(), "enquiries@example.test");
});

test("authentication failure and required STARTTLS failure produce safe errors", async () => {
  await save({ ...config(), password: "incorrect-test-password" });
  const failure = await request("/smtp/test", "POST", { to: "recipient@example.test" });
  assert.equal(failure.status, 502);
  const failureText = await failure.text();
  assert.match(failureText, /authentication failed/);
  assert.equal(failureText.includes("incorrect-test-password"), false);
  assert.equal(smtp.messages.length, 0);
  await save({ password: "test-password", security: "starttls" }, 1);
  assert.equal((await request("/smtp/test", "POST", { to: "recipient@example.test" })).status, 502);
  assert.equal(smtp.messages.length, 0);
});

test("email remains disabled without saved configuration regardless of legacy environment values", async () => {
  Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port), SMTP_USER: "test-user", SMTP_PASS: "test-password" });
  assert.equal(await sendMail({ to: "recipient@example.test", subject: "Must not send", text: "Disabled" }), false);
  assert.equal(smtp.messages.length, 0);
  await save();
  await save({ enabled: false, clearPassword: true }, 1);
  assert.equal(store.smtp.passwordEncrypted, "");
  assert.equal(await sendMail({ to: "recipient@example.test", subject: "Must not send", text: "Disabled" }), false);
  assert.equal((await request("/smtp/test", "POST", { to: "recipient@example.test" })).status, 400);
});

test("encrypted credentials cannot be decrypted with a different key or modified ciphertext", () => {
  const encrypted = encryptSettingSecret("test-password");
  assert.equal(decryptSettingSecret(encrypted), "test-password");
  const originalKey = process.env.SETTINGS_ENCRYPTION_KEY;
  process.env.SETTINGS_ENCRYPTION_KEY = "b".repeat(64);
  try { assert.throws(() => decryptSettingSecret(encrypted)); }
  finally { process.env.SETTINGS_ENCRYPTION_KEY = originalKey; }
  assert.throws(() => decryptSettingSecret(encrypted.slice(0, -2) + (encrypted.endsWith("00") ? "ff" : "00")));
  delete process.env.SETTINGS_ENCRYPTION_KEY;
  try {
    const fallback = encryptSettingSecret("test-password");
    assert.equal(decryptSettingSecret(fallback), "test-password");
    assert.notEqual(encryptSettingSecret("test-password"), fallback);
  } finally { process.env.SETTINGS_ENCRYPTION_KEY = originalKey; }
});

test("SMTP testing is rate limited per authenticated administrator", async () => {
  const user = "000000000000000000000009";
  for (let i = 0; i < 5; i++) assert.equal((await request("/smtp/test", "POST", { to: "recipient@example.test" }, user)).status, 400);
  const limited = await request("/smtp/test", "POST", { to: "recipient@example.test" }, user);
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get("ratelimit"));
});

test("logo upload is permission-checked, rejects non-images, and keeps the SMTP version", async () => {
  mocks.push(mock.method(cloudinary.uploader, "upload_stream", (options, done) => new Writable({
    write(chunk, encoding, next) { next(); },
    final(next) { done(null, { public_id: "branding/logo", secure_url: "https://example.test/logo.png", resource_type: "image", bytes: 8 }); next(); },
  })));
  mocks.push(mock.method(MediaAsset, "findOneAndUpdate", async () => ({})));
  const upload = bytes => {
    const body = new FormData();
    body.append("logo", new Blob([bytes], { type: "image/png" }), "logo.png");
    return fetch(`${base}/logo`, { method: "PUT", headers: { Authorization: `Bearer ${jwt.sign({ user: { id: actorId } }, process.env.JWT_SECRET)}` }, body });
  };
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  await save();

  assert.equal((await upload(Buffer.from("<svg/>"))).status, 400);
  assert.equal((await upload(Buffer.alloc(1024 * 1024 + 1))).status, 413);
  allowed = new Set([PERMISSIONS.SETTINGS_VIEW]);
  assert.equal((await upload(png)).status, 403);
  allowed = new Set(Object.values(PERMISSIONS));
  assert.equal((await upload(png)).status, 200);
  assert.equal(store.version, 1);
  assert.equal(store.smtp.fromName, "Repository Test");

  const branding = () => fetch(base.replace("/admin/settings", "/branding")).then(response => response.json());
  assert.deepEqual(await branding(), { logoUrl: "https://example.test/logo.png" });
  assert.equal((await request("/logo", "DELETE")).status, 200);
  assert.deepEqual(await branding(), { logoUrl: "" });
});

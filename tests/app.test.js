import assert from "node:assert/strict";
import { after, before, mock, test } from "node:test";
import { once } from "node:events";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import app from "../app.js";
import User from "../models/User.js";
import UserDetails from "../models/UserDetails.js";
import Role from "../models/Role.js";
import Permission from "../models/Permission.js";
import Submission from "../models/Submission.js";
import { DEFAULT_ROLE } from "../constants/roles.js";
import ActivityLog from "../models/ActivityLog.js";
import EmailOtp from "../models/EmailOtp.js";
import { createHmac } from "node:crypto";
import { sendRegistrationOtp } from "../services/auth.service.js";

let listener;
let base;
const originalSecret = process.env.JWT_SECRET;
const logWrite = mock.method(ActivityLog, "create", async () => ({}));
const userId = "000000000000000000000001";
const roleId = "000000000000000000000002";
const submissionId = "000000000000000000000003";
const token = () => jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET);
const post = data => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
const request = (path, options) => fetch(`${base}${path}`, options);

before(async () => {
  process.env.JWT_SECRET = "backend-structure-test-secret";
  listener = app.listen(0, "127.0.0.1");
  await once(listener, "listening");
  base = `http://127.0.0.1:${listener.address().port}`;
});

after(async () => {
  logWrite.mock.restore();
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
  await new Promise(resolve => {
    listener.close(resolve);
    listener.closeAllConnections();
  });
});

test("the assembled app serves system and reference routes", async () => {
  assert.equal((await request("/")).status, 200);
  assert.equal((await (await request("/api/health")).json()).status, "OK");
  // Master lists are public but validated before they reach storage.
  assert.equal((await request("/api/reference/masters?type=planet")).status, 400);
  assert.equal((await request("/api/reference/masters?type=state&parent=nope")).status, 400);
});

test("all private API groups enforce authentication before accessing storage", async () => {
  for (const path of ["/api/auth/me", "/api/users/profile", "/api/admin/stats", "/api/admin/dashboard",
    "/api/submissions/my", `/api/submissions/${submissionId}/versions`,
    "/api/amendments/my", "/api/collab/requests"]) {
    assert.equal((await request(path)).status, 401, path);
  }
  assert.equal((await request("/api/uploads", { method: "POST" })).status, 401);
  assert.equal((await request(`/api/admin/users/${userId}`, { ...post({ name: "X" }), method: "PATCH" })).status, 401);
});

test("an administrator creates an account with a non-admin role and a profile record", async () => {
  const { createUser } = await import("../services/admin.service.js");
  const created = [];
  class FakeUser { constructor(data) { Object.assign(this, data, { _id: "u1" }); } async save() { created.push(this); } }
  const existing = new Set(["taken@example.com"]);
  const models = {
    User: Object.assign(FakeUser, { findOne: async ({ email }) => (existing.has(email) ? {} : null), findByIdAndDelete: async () => {} }),
    UserDetails: { create: async (data) => created.push(data) },
    Role: { findOne: async ({ name }) => ({ _id: `role-${name}` }) },
  };
  const result = await createUser({ data: { name: " Ana ", email: "Ana@Example.com", password: "Secret#123", role: "Researcher" } }, models);
  assert.deepEqual([result.user.email, result.user.name, result.user.role], ["ana@example.com", "Ana", "Researcher"]);
  assert.equal(created[0].role, "role-Researcher");
  assert.deepEqual(created[1], { user: "u1" });
  await assert.rejects(createUser({ data: { name: "B", email: "TAKEN@example.com", password: "x" } }, models), e => e.statusCode === 409);
  await assert.rejects(createUser({ data: { name: "B", email: "b@example.com", password: "x", role: "SuperAdmin" } }, models), e => e.statusCode === 400);
});

test("an administrator's user edit rejects a malformed user id", async () => {
  const { updateUser } = await import("../services/admin.service.js");
  await assert.rejects(updateUser({ id: "nope", data: { name: "X" } }), error => error.statusCode === 404);
});

test("invalid auth inputs are rejected before services run", async () => {
  const response = await request("/api/auth/register", post({ email: "invalid" }));
  assert.equal(response.status, 400);
  assert.ok((await response.json()).errors.length >= 2);
  const reset = await request("/api/auth/reset-password", post({ token: "example", password: "weak" }));
  assert.equal(reset.status, 400);
});

test("login returns the bearer token expected by the ERP", async t => {
  const connect = t.mock.method(mongoose, "connect", async () => ({ connection: { host: "fixture", name: "fixture" } }));
  t.mock.method(User, "findOne", ({ email }) => {
    assert.equal(email, "visitor@example.test");
    return { select: async () => ({ id: userId, comparePassword: async password => password === "Example!123" }) };
  });
  const response = await request("/api/auth/login", post({ email: "visitor@example.test", password: "Example!123" }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(jwt.verify(result.token, process.env.JWT_SECRET).user.id, userId);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(connect.mock.callCount(), 1);
});

test("registration creates a default role and profile through the canonical service", async t => {
  t.mock.method(mongoose, "connect", async () => ({ connection: { host: "fixture", name: "fixture" } }));
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(Role, "findOne", async filter => {
    assert.equal(filter.name, DEFAULT_ROLE);
    return { _id: roleId };
  });
  const saved = t.mock.method(User.prototype, "save", async function() {
    assert.equal(String(this.role), roleId);
    return this;
  });
  const details = t.mock.method(UserDetails, "create", async input => input);
  const codeHash = createHmac("sha256", process.env.JWT_SECRET).update("visitor@example.test:123456").digest("hex");
  t.mock.method(EmailOtp, "findOneAndUpdate", async () => ({ codeHash }));
  const consumed = t.mock.method(EmailOtp, "deleteOne", async () => ({}));
  const input = { name: "Example Visitor", email: "visitor@example.test", password: "Example!123" };
  assert.equal((await request("/api/auth/register", post(input))).status, 400);
  const wrong = await request("/api/auth/register", post({ ...input, otp: "000000" }));
  assert.equal(wrong.status, 400);
  assert.equal(saved.mock.callCount(), 0);
  const response = await request("/api/auth/register", post({ ...input, otp: "123456" }));
  assert.equal(response.status, 200);
  assert.equal(consumed.mock.callCount(), 1);
  const result = await response.json();
  assert.ok(jwt.verify(result.token, process.env.JWT_SECRET).user.id);
  assert.equal(saved.mock.callCount(), 1);
  assert.equal(details.mock.callCount(), 1);
});

test("a sign-up code is emailed, stored only as a hash, and throttled", async t => {
  t.mock.method(mongoose, "connect", async () => ({ connection: { host: "fixture", name: "fixture" } }));
  t.mock.method(User, "findOne", async () => null);
  let stored;
  const store = t.mock.method(EmailOtp, "findOneAndUpdate", async (filter, update) => { stored = update.$set; });
  let mail;
  const input = { data: { email: " Visitor@Example.test " } };
  const result = await sendRegistrationOtp(input, async message => { mail = message; return true; });
  const otp = mail.text.match(/\d{6}/)[0];
  assert.equal(mail.to, "visitor@example.test");
  assert.ok(!JSON.stringify(result).includes(otp));
  assert.notEqual(stored.codeHash, otp);
  assert.equal(stored.expiresAt - stored.sentAt, 10 * 60 * 1000);

  t.mock.method(EmailOtp, "updateOne", async () => ({}));
  await assert.rejects(sendRegistrationOtp(input, async () => false), e => e.statusCode === 503);
  store.mock.mockImplementation(async () => { throw Object.assign(new Error("duplicate"), { code: 11000 }); });
  await assert.rejects(sendRegistrationOtp(input, async () => true), e => e.statusCode === 429);
});

test("permission checks reject an authenticated user without the required grant", async t => {
  t.mock.method(User, "findById", () => ({ select: async () => ({ role: roleId }) }));
  t.mock.method(Permission, "findOne", () => ({ select: async () => null }));
  const response = await request("/api/admin/stats", { headers: { Authorization: `Bearer ${token()}` } });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).errors[0].msg, "Insufficient permissions");
});

test("revision access checks ownership and validates IDs", async t => {
  const lookup = t.mock.method(Submission, "findOne", async filter => {
    assert.equal(filter.userId, userId);
    assert.equal(filter._id, submissionId);
    return null;
  });
  const headers = { Authorization: `Bearer ${token()}` };
  assert.equal((await request(`/api/submissions/${submissionId}/versions`, { headers })).status, 404);
  assert.equal((await request("/api/submissions/not-an-id/versions", { headers })).status, 400);
  assert.equal(lookup.mock.callCount(), 1);
});

test("avatar and standalone uploads keep their missing-file error responses", async () => {
  const headers = { Authorization: `Bearer ${token()}` };
  for (const path of ["/api/auth/avatar", "/api/uploads"]) {
    const response = await request(path, { method: "POST", headers });
    assert.equal(response.status, 400);
    assert.ok((await response.json()).errors[0].msg);
  }
});

test("forwarded upload errors reach the final error middleware", async () => {
  const form = new FormData();
  form.set("file", new Blob(["unsupported"], { type: "text/plain" }), "note.txt");
  const response = await request("/api/uploads", {
    method: "POST", headers: { Authorization: `Bearer ${token()}` }, body: form,
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).errors[0].msg, "File type not allowed");
});

test("logout succeeds for the bearer client", async () => {
  const response = await request("/api/auth/logout", { method: "POST" });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).message, "Logged out successfully");
});

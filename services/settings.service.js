import Setting from "../models/Setting.js";
import ServiceError from "../utils/ServiceError.js";
import { decryptSettingSecret, encryptSettingSecret } from "../utils/settingsEncryption.js";
import { uploadContentFile } from "./storage.service.js";

const fields = ["enabled", "host", "port", "security", "authEnabled", "username", "fromName", "fromEmail", "replyTo", "contactEmail", "supportEmail"];
const fail = message => { throw new ServiceError(400, { errors: [{ msg: message }] }); };
export const validEmail = value => typeof value === "string" && value.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);

function publicSettings(document) {
  const source = document?.toObject ? document.toObject() : document;
  const smtp = Object.fromEntries(fields.map(field => [field, source.smtp[field]]));
  smtp.hasPassword = Boolean(source.smtp.passwordEncrypted);
  return { schemaVersion: source.schemaVersion, version: source.version, smtp, logoUrl: source.logoUrl || "",
    updatedAt: source.updatedAt || null, updatedBy: source.updatedBy || null };
}

async function load() {
  return await Setting.findById("application").select("+smtp.passwordEncrypted").lean();
}

export async function getSettings() {
  return publicSettings(await load() || new Setting());
}

export async function saveSmtpSettings(body, actorId) {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some(key => !["version", "smtp"].includes(key))) fail("Provide version and smtp settings only.");
  if (!Number.isSafeInteger(body.version) || body.version < 0 || body.version === Number.MAX_SAFE_INTEGER) fail("Provide a valid settings version.");
  const input = body.smtp;
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Provide the SMTP configuration.");
  if (Object.keys(input).some(key => ![...fields, "password", "clearPassword"].includes(key))) fail("Unknown SMTP setting.");
  const current = await load();
  if (body.version !== (current?.version || 0)) throw new ServiceError(409, { errors: [{ msg: "Settings were changed by another administrator. Reload before saving." }] });
  const smtp = { ...(current?.smtp || new Setting().toObject().smtp) };
  for (const field of fields) {
    if (!(field in input)) continue;
    const value = input[field];
    if (["enabled", "authEnabled"].includes(field)) {
      if (typeof value !== "boolean") fail(`${field} must be true or false.`);
    } else if (field === "port") {
      if (!Number.isInteger(value) || value < 1 || value > 65535) fail("SMTP port must be between 1 and 65535.");
    } else if (typeof value !== "string" || /[\r\n\0]/.test(value)) fail(`Invalid ${field}.`);
    smtp[field] = typeof value === "string" ? value.trim() : value;
  }
  if (smtp.host && !/^[a-z\d._:[\]-]+$/i.test(smtp.host)) fail("Enter an SMTP hostname or IP address, without a URL or path.");
  for (const field of ["fromEmail", "replyTo", "contactEmail", "supportEmail"]) if (smtp[field] && !validEmail(smtp[field])) fail(`Enter a valid ${field} email address.`);
  if (input.password !== undefined && (typeof input.password !== "string" || Buffer.byteLength(input.password, "utf8") > 4096 || input.password.includes("\0"))) fail("The SMTP password must be a string of at most 4096 UTF-8 bytes without null characters.");
  if (input.clearPassword !== undefined && typeof input.clearPassword !== "boolean") fail("clearPassword must be true or false.");
  if (input.clearPassword && input.password) fail("Choose either a replacement password or clear the stored password.");
  if (input.clearPassword) smtp.passwordEncrypted = "";
  else if (input.password) smtp.passwordEncrypted = encryptSettingSecret(input.password);
  const candidate = new Setting({ smtp, updatedBy: actorId });
  try { await candidate.validate(); }
  catch { fail("Check the SMTP configuration. Enabled SMTP requires a host and sender email; authentication also requires a username and password."); }
  let saved;
  try {
    saved = await Setting.findOneAndUpdate({ _id: "application", version: body.version }, {
      $set: { smtp: candidate.toObject().smtp, updatedBy: actorId, version: body.version + 1 },
      $setOnInsert: { schemaVersion: 1 },
    }, { upsert: !current, new: true, runValidators: true }).select("+smtp.passwordEncrypted");
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  if (!saved) throw new ServiceError(409, { errors: [{ msg: "Settings were changed by another administrator. Reload before saving." }] });
  return publicSettings(saved);
}

export async function getBranding() {
  return { logoUrl: (await load())?.logoUrl || "" };
}

// The logo does not bump `version`, so an open email form can still be saved afterwards.
async function setLogoUrl(logoUrl, actorId) {
  const saved = await Setting.findOneAndUpdate({ _id: "application" }, {
    $set: { logoUrl, updatedBy: actorId },
    $setOnInsert: { schemaVersion: 1, version: 0 },
  }, { upsert: true, new: true, runValidators: true }).select("+smtp.passwordEncrypted");
  return { logoUrl: saved.logoUrl };
}

export async function saveLogo(file, actorId) {
  // Check the file's own signature: the declared mimetype comes from the client.
  const signature = file?.buffer.toString("hex", 0, 12) || "";
  if (!/^(89504e470d0a1a0a|ffd8ff|52494646.{8}57454250)/.test(signature)) fail("Upload a PNG, JPG or WebP image.");
  const uploaded = await uploadContentFile(file.buffer, "branding", file.originalname, actorId, file.mimetype);
  return setLogoUrl(uploaded.secure_url, actorId);
}

export async function removeLogo(actorId) {
  return setLogoUrl("", actorId);
}

export async function getSmtpConfiguration() {
  const settings = await load();
  if (!settings?.smtp?.enabled) return null;
  const { passwordEncrypted, ...smtp } = settings.smtp;
  return { ...smtp, password: smtp.authEnabled ? decryptSettingSecret(passwordEncrypted) : "" };
}

export async function getContactRecipient() {
  const settings = await getSettings();
  return settings.smtp.enabled ? settings.smtp.contactEmail || settings.smtp.supportEmail || settings.smtp.fromEmail : "";
}

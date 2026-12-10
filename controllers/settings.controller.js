import { getBranding, getSettings, removeLogo, saveLogo, saveSmtpSettings } from "../services/settings.service.js";
import { testSmtp } from "../services/smtp.service.js";
import ServiceError from "../utils/ServiceError.js";

function failure(res, error) {
  if (error instanceof ServiceError) return res.status(error.statusCode).json(error.payload);
  console.error("Settings request failed:", error.name);
  return res.status(503).json({ errors: [{ msg: "Settings are temporarily unavailable. Please try again." }] });
}

export async function get(req, res) {
  res.set("Cache-Control", "no-store");
  try { return res.json(await getSettings()); }
  catch (error) { return failure(res, error); }
}

export async function updateSmtp(req, res) {
  res.set("Cache-Control", "no-store");
  try { return res.json(await saveSmtpSettings(req.body, req.userId)); }
  catch (error) { return failure(res, error); }
}

export async function branding(req, res) {
  try { return res.json(await getBranding()); }
  catch (error) { return failure(res, error); }
}

export async function updateLogo(req, res) {
  try { return res.json(await saveLogo(req.file, req.userId)); }
  catch (error) { return failure(res, error); }
}

export async function deleteLogo(req, res) {
  try { return res.json(await removeLogo(req.userId)); }
  catch (error) { return failure(res, error); }
}

export async function sendTest(req, res) {
  try { return res.json(await testSmtp(req.body?.to)); }
  catch (error) { return failure(res, error); }
}

import ServiceError from "./ServiceError.js";

// Escape user text placed inside email HTML.
export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Search input is matched literally, never as a pattern (avoids ReDoS and operator injection).
export const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Multipart forms send arrays/objects as JSON strings; malformed input is a client error, not a 500.
export function parseJsonField(value, field = "field") {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    throw new ServiceError(400, { errors: [{ msg: `Invalid ${field}` }] });
  }
}

// Clamp page/limit query values so NaN or huge numbers cannot reach Mongo.
export function pageParams(page, limit, maxLimit = 100) {
  const p = Math.max(1, parseInt(page) || 1);
  const l = Math.min(maxLimit, Math.max(1, parseInt(limit) || 20));
  return { page: p, limit: l, skip: (p - 1) * l };
}

import { isIP } from "node:net";

export const CAPTURE_LIMIT = 16 * 1024;
const sensitive = /password|passwd|passphrase|token|secret|authorization|cookie|credential|signature|consent|verification|apikey|privatekey|cloudinaryid|otp/;
const privateField = /^(buffer|rawbody|file|files|filecontent|document|attachments|assets|stack|value)$|(?:fileurl|contenturl)$/;

// Bound traversal as well as stored size; never mutate the original request/response.
export function sanitizeActivityData(value) {
  let truncated = false;
  let budget = CAPTURE_LIMIT - 128;
  const seen = new WeakSet();
  function visit(input, depth = 0) {
    if (budget <= 32 || depth > 6) { truncated = true; return "[Truncated]"; }
    budget -= 16;
    if (input == null) return null;
    if (typeof input === "string") {
      // Six bytes per character covers JSON escaping, including control characters.
      const result = input.slice(0, Math.min(2000, Math.floor(budget / 6)));
      if (result.length < input.length) truncated = true;
      budget -= Buffer.byteLength(JSON.stringify(result));
      return result;
    }
    if (typeof input === "number" || typeof input === "boolean") { budget -= 16; return input; }
    if (typeof input === "bigint") return String(input);
    if (typeof input !== "object") return "[Not captured]";
    if (Buffer.isBuffer(input) || ArrayBuffer.isView(input)) return "[Binary omitted]";
    if (seen.has(input)) return "[Circular]";
    seen.add(input);
    if (input instanceof Date) return input.toISOString();
    if (typeof input.toJSON === "function") return visit(input.toJSON(), depth + 1);
    if (Array.isArray(input)) {
      if (input.length > 20) truncated = true;
      const result = [];
      for (const item of input.slice(0, 20)) {
        if (budget <= 0) { truncated = true; break; }
        result.push(visit(item, depth + 1));
      }
      return result;
    }
    const result = {};
    let count = 0;
    for (const key of Object.keys(input)) {
      if (++count > 50 || budget <= 0) { truncated = true; break; }
      if (["__proto__", "constructor", "prototype"].includes(key)) continue;
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      const safeKey = key.slice(0, 100).replace(/[.$]/g, "_");
      budget -= Buffer.byteLength(safeKey) + 8;
      result[safeKey] = sensitive.test(normalized) || privateField.test(normalized) ? "[REDACTED]" : visit(input[key], depth + 1);
    }
    return result;
  }
  try {
    const data = visit(value);
    if (Buffer.byteLength(JSON.stringify(data)) > CAPTURE_LIMIT) return { data: "[Payload exceeds capture limit]", truncated: true };
    return { data, truncated };
  } catch {
    return { data: "[Unable to capture payload]", truncated: true };
  }
}

export function activityAction(method, path, body = {}) {
  const auth = path.match(/\/auth\/(login|logout|register|forgot-password|reset-password|refresh-token)\/?$/i)?.[1];
  if (auth) return auth.toUpperCase().replaceAll("-", "_");
  if (/\/download\/?$/i.test(path)) return "DOWNLOAD";
  if (/\/view\/?$/i.test(path)) return "VIEW";
  if (method === "POST" && /\/(uploads|avatar)\/?$/i.test(path)) return "UPLOAD";
  if (["PATCH", "POST"].includes(method) && /\/(status|approve|review)\/?$/i.test(path)) {
    if (body?.status === "approved" || body?.approved === true || body?.action === "approve") return "APPROVE";
    if (body?.status === "rejected" || body?.approved === false || body?.action === "reject") return "REJECT";
  }
  return ({ POST: "CREATE", PUT: "UPDATE", PATCH: "UPDATE", DELETE: "DELETE" })[method] || "REQUEST";
}

function safeUrl(value, originOnly = false) {
  try {
    const url = new URL(String(value));
    return ["http:", "https:"].includes(url.protocol) ? (url.origin + (originOnly ? "" : url.pathname)).slice(0, 1024) : "";
  } catch { return ""; }
}

export function clientDetails(req) {
  const userAgent = String(req.headers["user-agent"] || "").slice(0, 1000);
  const browser = /Edg(?:e|A|iOS)?\//i.test(userAgent) ? "Edge"
    : /OPR\/|Opera/i.test(userAgent) ? "Opera"
    : /SamsungBrowser/i.test(userAgent) ? "Samsung Internet"
    : /Firefox|FxiOS/i.test(userAgent) ? "Firefox"
    : /Chrome|CriOS/i.test(userAgent) ? "Chrome"
    : /Safari/i.test(userAgent) ? "Safari" : "Unknown";
  const os = /iPhone|iPad|iPod|Macintosh.*Mobile/i.test(userAgent) ? "iOS"
    : /Android/i.test(userAgent) ? "Android" : /Windows/i.test(userAgent) ? "Windows"
    : /CrOS/i.test(userAgent) ? "Chrome OS" : /Macintosh|Mac OS X/i.test(userAgent) ? "macOS"
    : /Linux/i.test(userAgent) ? "Linux" : "Unknown";
  const device = /bot|crawler|spider/i.test(userAgent) ? "Bot"
    : /iPad|Tablet|Macintosh.*Mobile|Android(?!.*Mobile)/i.test(userAgent) ? "Tablet"
    : /Mobile|iPhone|iPod/i.test(userAgent) ? "Mobile" : userAgent ? "Desktop" : "Unknown";
  const rawIp = String(req.ip || req.socket?.remoteAddress || "").replace(/^::ffff:/, "");
  const forwardedFor = String(req.headers["x-forwarded-for"] || "").slice(0, 512)
    .split(",").map(value => value.trim()).filter(value => isIP(value)).slice(0, 10).join(", ");
  return {
    ipAddress: isIP(rawIp) ? rawIp : "", forwardedFor, browser, os, device, userAgent,
    origin: safeUrl(req.headers.origin, true), referrer: safeUrl(req.headers.referer),
  };
}

export function safeRequestHeaders(headers, client) {
  const allowed = ["accept", "accept-encoding", "accept-language", "content-type", "content-length", "host", "user-agent", "origin", "referer", "x-forwarded-for"];
  const result = {};
  for (const name of allowed) if (headers[name] !== undefined) result[name] = headers[name];
  if (headers.origin) result.origin = client.origin;
  if (headers.referer) result.referer = client.referrer;
  if (headers["x-forwarded-for"]) result["x-forwarded-for"] = client.forwardedFor;
  for (const name of Object.keys(headers)) {
    if (sensitive.test(name.toLowerCase().replace(/[^a-z0-9]/g, ""))) result[name] = "[REDACTED]";
  }
  return result;
}

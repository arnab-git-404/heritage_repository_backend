import assert from "node:assert/strict";
import { after, before, mock, test } from "node:test";
import { once, EventEmitter } from "node:events";
import jwt from "jsonwebtoken";
import app from "../app.js";
import ActivityLog from "../models/ActivityLog.js";
import User from "../models/User.js";
import Permission from "../models/Permission.js";
import RolePermission from "../models/RolePermission.js";
import { parseActivityQuery } from "../services/activityLog.service.js";
import { activityLog } from "../middlewares/activityLog.middleware.js";
import { activityAction, clientDetails, sanitizeActivityData, CAPTURE_LIMIT } from "../services/activityLogCapture.js";

const records = [];
const actorId = "000000000000000000000001";
const roleId = "000000000000000000000002";
const originalSecret = process.env.JWT_SECRET;
const write = mock.method(ActivityLog, "create", async entry => {
  const record = new ActivityLog(entry);
  await record.validate();
  records.push(record.toObject());
  return record;
});
let listener;
let base;
const headers = () => ({ Authorization: `Bearer ${jwt.sign({ user: { id: actorId } }, process.env.JWT_SECRET)}` });
const request = (path, init) => fetch(`${base}/api${path}`, init);
const lastLog = async () => {
  // The writer runs after the response finishes, independently of its delivery.
  await new Promise(resolve => setImmediate(resolve));
  return records.at(-1);
};

before(async () => {
  process.env.JWT_SECRET = "activity-log-test-secret";
  listener = app.listen(0, "127.0.0.1");
  await once(listener, "listening");
  base = `http://127.0.0.1:${listener.address().port}`;
});

after(async () => {
  await new Promise(resolve => { listener.close(resolve); listener.closeAllConnections(); });
  write.mock.restore();
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

function allowRead(t, allowed = true) {
  t.mock.method(User, "findById", () => ({ select: async () => ({ role: roleId }) }));
  t.mock.method(Permission, "findOne", filter => {
    assert.equal(filter.name, "activity_log:view");
    return { select: async () => ({ _id: roleId }) };
  });
  t.mock.method(RolePermission, "exists", async () => allowed);
}

test("records one request with correlation, duration, and verified actor, without private inputs", async () => {
  const before = records.length;
  const response = await request("/auth/logout?token=private-query", {
    method: "POST",
    headers: { ...headers(), Cookie: "private-cookie" },
  });
  assert.equal(response.status, 200);
  const log = await lastLog();
  assert.equal(records.length, before + 1);
  assert.equal(log.requestId, response.headers.get("x-request-id"));
  assert.equal(log.path, "/api/auth/logout");
  assert.equal(String(log.actorId), actorId);
  assert.equal(log.actorType, "user");
  assert.equal(log.statusCode, 200);
  assert.equal(log.outcome, "success");
  assert.ok(log.durationMs >= 0);
  assert.ok(log.startedAt instanceof Date);
  const serialized = JSON.stringify(log);
  for (const privateValue of ["private-query", "private-cookie", headers().Authorization]) assert.equal(serialized.includes(privateValue), false);
});

test("invalid credentials cannot impersonate an actor, and sensitive request fields are redacted", async () => {
  const response = await request("/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer invalid-token" },
    body: JSON.stringify({ email: "invalid", password: "private-password" }),
  });
  assert.equal(response.status, 400);
  const log = await lastLog();
  assert.equal(log.actorId, null);
  assert.equal(log.actorType, "anonymous");
  assert.equal(log.outcome, "client_error");
  assert.equal(JSON.stringify(log).includes("private-password"), false);
  assert.equal(log.requestBody.password, "[REDACTED]");
  assert.equal(log.action, "LOGIN");
});

test("write failures are logged while CORS preflight is skipped", async () => {
  const badJson = await request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(badJson.status, 400);
  assert.equal((await lastLog()).statusCode, 400);
  const before = records.length;
  const preflight = await request("/approved", { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  await lastLog();
  assert.equal(records.length, before);
  const missing = await request("/does-not-exist", { method: "POST" });
  assert.equal(missing.status, 404);
  assert.equal((await lastLog()).path, "/api/does-not-exist");
});

test("activity log reads require authentication and the dedicated permission", async t => {
  assert.equal((await request("/admin/activity-logs")).status, 401);
  allowRead(t, false);
  assert.equal((await request("/admin/activity-logs", { headers: headers() })).status, 403);
});

test("log listing returns scoped pagination and filters without recording its own read", async t => {
  allowRead(t);
  t.mock.method(User, "find", () => ({ select: () => ({ lean: async () => [{ _id: actorId }] }) }));
  const item = { ...records[0], actorId: { _id: actorId, name: "Example Admin" } };
  const filters = [];
  t.mock.method(ActivityLog, "find", filter => {
    filters.push(filter);
    const query = {
      populate(options) { assert.equal(options.path, "actorId"); assert.equal(options.select, "name email role"); return query; },
      sort(value) { assert.deepEqual(value, { createdAt: -1, _id: -1 }); return query; },
      skip(value) { assert.equal(value, 10); return query; },
      limit(value) { assert.equal(value, 10); return query; },
      lean: async () => [item],
    };
    return query;
  });
  t.mock.method(ActivityLog, "countDocuments", async () => 11);
  const before = records.length;
  const response = await request("/admin/activity-logs?page=2&limit=10&q=%5Bapi%5D&method=POST&statusCode=200", { headers: headers() });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.total, 11);
  assert.equal(result.page, 2);
  assert.equal(result.totalPages, 2);
  assert.equal(result.items[0].actorId.name, "Example Admin");
  assert.equal(filters[0].$or[0].path.$regex, "\\[api\\]");
  assert.deepEqual(filters[0].$or.at(-1).actorId.$in, [actorId]);
  assert.equal(filters[0].method, "POST");
  assert.equal(filters[0].statusCode, 200);
  assert.deepEqual(result.summary, { totalLogs: 11, loadedSuccess: 1, loadedFailed: 0, loadedRows: 1 });
  assert.ok(result.actions.includes("LOGIN"));
  for (const key of ["requestBody", "queryParams", "requestHeaders", "responseBody", "userAgent"]) assert.equal(key in result.items[0], false);
  await lastLog();
  assert.equal(records.length, before);
});

test("malformed filters and object injection are rejected before querying logs", async t => {
  allowRead(t);
  const read = t.mock.method(ActivityLog, "find", () => { throw new Error("Must not query storage"); });
  for (const query of ["page=0", "limit=101", "actorId=bad", "q[$ne]=x", "outcome=unknown", "statusCode=600", "action=invalid", "method=GET"]) {
    assert.equal((await request(`/admin/activity-logs?${query}`, { headers: headers() })).status, 400, query);
  }
  assert.equal(read.mock.callCount(), 0);
  assert.throws(() => parseActivityQuery({ from: "2026-12-02T00:00:00Z", to: "2026-12-01T00:00:00Z" }));
  assert.throws(() => parseActivityQuery({ from: "tomorrow" }));
  const parsed = parseActivityQuery({ actorId, from: "2026-11-01T00:00:00Z", to: "2026-11-30T23:59:59Z" });
  assert.equal(String(parsed.filter.actorId), actorId);
  assert.ok(parsed.filter.createdAt.$gte instanceof Date);
});

test("detail reads use the same permission and return sanitized captures only on demand", async t => {
  const id = "000000000000000000000003";
  assert.equal((await request(`/admin/activity-logs/${id}`)).status, 401);
  allowRead(t);
  const source = records.find(log => log.action === "LOGIN");
  t.mock.method(ActivityLog, "findById", requested => {
    assert.equal(requested, id);
    const query = {
      select(fields) { assert.ok(fields.includes("+requestBody")); return query; },
      populate: () => query,
      lean: async () => source,
    };
    return query;
  });
  const response = await request(`/admin/activity-logs/${id}`, { headers: headers() });
  assert.equal(response.status, 200);
  const detail = await response.json();
  assert.equal(detail.requestBody.password, "[REDACTED]");
  assert.equal(detail.action, "LOGIN");
  assert.equal((await request("/admin/activity-logs/bad", { headers: headers() })).status, 400);
});

test("missing activity details return 404 without fabricating an entry", async t => {
  allowRead(t);
  t.mock.method(ActivityLog, "findById", () => {
    const query = { select: () => query, populate: () => query, lean: async () => null };
    return query;
  });
  assert.equal((await request("/admin/activity-logs/000000000000000000000003", { headers: headers() })).status, 404);
});

test("request client metadata uses the trusted remote IP and sanitizes forwarded URLs", async () => {
  const response = await request("/auth/logout", { method: "POST", headers: {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "X-Forwarded-For": "42.105.142.111", Origin: "https://heritage.example.test",
    Referer: "https://heritage.example.test/admin?token=private-referrer", "X-Unknown-Secret": "private-header",
  } });
  assert.equal(response.status, 200);
  const log = await lastLog();
  assert.equal(log.browser, "Chrome");
  assert.equal(log.os, "Windows");
  assert.equal(log.device, "Desktop");
  assert.equal(log.forwardedFor, "42.105.142.111");
  assert.equal(log.ipAddress, "127.0.0.1");
  assert.equal(log.referrer, "https://heritage.example.test/admin");
  assert.equal(log.origin, "https://heritage.example.test");
  assert.equal(JSON.stringify(log).includes("private-referrer"), false);
  assert.equal(JSON.stringify(log).includes("private-header"), false);
  assert.equal(clientDetails({ headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile Safari/604.1" } }).device, "Mobile");
});

test("capture redacts nested credentials and private files, bounds payloads, and handles cycles", () => {
  const source = { name: "Visible", nested: { new_password: "private", accessToken: "private", digitalSignature: "private" },
    consent: { fileUrl: "private" }, contentUrl: "private", assets: [{ url: "private" }], items: Array.from({ length: 1000 }, () => "x".repeat(5000)) };
  const result = sanitizeActivityData(source);
  assert.equal(result.data.name, "Visible");
  assert.equal(result.data.nested.new_password, "[REDACTED]");
  assert.equal(JSON.stringify(result).includes("private"), false);
  assert.equal(source.nested.new_password, "private");
  assert.equal(result.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(result.data)) <= CAPTURE_LIMIT);
  const circular = {}; circular.self = circular;
  assert.equal(sanitizeActivityData(circular).data.self, "[Circular]");
  assert.equal(activityAction("PATCH", "/api/admin/submissions/123/status", { status: "approved" }), "APPROVE");
  assert.equal(activityAction("POST", "/api/auth/reset-password"), "RESET_PASSWORD");
});

test("read failures return 503 without creating a write activity entry", async t => {
  allowRead(t);
  t.mock.method(ActivityLog, "find", () => { throw new Error("Storage unavailable"); });
  t.mock.method(console, "error", () => {});
  const before = records.length;
  const response = await request("/admin/activity-logs", { headers: headers() });
  assert.equal(response.status, 503);
  await lastLog();
  assert.equal(records.length, before);
});

test("a failed log write does not change the API response", async t => {
  t.mock.method(ActivityLog, "create", async () => { throw new Error("Storage unavailable"); });
  const error = t.mock.method(console, "error", () => {});
  assert.equal((await request("/auth/logout", { method: "POST" })).status, 200);
  await lastLog();
  assert.equal(error.mock.callCount(), 1);
});

test("an interrupted response is recorded once as aborted", async () => {
  const response = new EventEmitter();
  response.setHeader = () => {};
  response.writableFinished = false;
  response.statusCode = 200;
  const before = records.length;
  activityLog({ method: "PATCH", originalUrl: "/api/submissions/123", headers: {} }, response, () => {});
  response.emit("close");
  response.emit("finish");
  const log = await lastLog();
  assert.equal(records.length, before + 1);
  assert.equal(log.statusCode, 499);
  assert.equal(log.outcome, "aborted");
});

test("only the four write methods are recorded and the schema rejects excluded methods", async () => {
  for (const method of ["GET", "HEAD", "OPTIONS", "TRACE", "CONNECT"]) {
    let continued = false;
    activityLog({ method }, {}, () => { continued = true; });
    assert.equal(continued, true, method);
    await assert.rejects(new ActivityLog({ ...records[0], method }).validate());
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const before = records.length;
    assert.equal((await request("/does-not-exist", { method })).status, 404);
    assert.equal((await lastLog()).method, method);
    assert.equal(records.length, before + 1, method);
  }
  assert.deepEqual(parseActivityQuery({}).filter.method, { $in: ["POST", "PUT", "PATCH", "DELETE"] });
});

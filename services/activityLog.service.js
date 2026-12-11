import mongoose from "mongoose";
import ActivityLog, { HTTP_METHODS, ACTIVITY_OUTCOMES, ACTIVITY_ACTIONS } from "../models/ActivityLog.js";
import User from "../models/User.js";
import ServiceError from "../utils/ServiceError.js";

const invalid = message => { throw new ServiceError(400, { errors: [{ msg: message }] }); };

function text(query, key, maxLength = 200) {
  if (query[key] === undefined) return "";
  if (typeof query[key] !== "string" || query[key].length > maxLength) invalid(`Invalid ${key}`);
  return query[key].trim();
}

function integer(value, fallback, max, field) {
  if (!value) return fallback;
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) invalid(`Invalid ${field}`);
  return Number(value);
}

export function parseActivityQuery(query) {
  const page = integer(text(query, "page"), 1, 1000000, "page");
  const limit = integer(text(query, "limit"), 30, 100, "limit");
  const filter = { method: { $in: HTTP_METHODS } };
  const q = text(query, "q");
  if (q) {
    const literal = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    filter.$or = ["path", "actorIdentifier", "ipAddress", "browser", "os"].map(field => ({ [field]: literal }));
  }
  const action = text(query, "action");
  if (action) {
    if (!ACTIVITY_ACTIONS.includes(action)) invalid("Invalid action");
    filter.action = action;
  }
  const method = text(query, "method");
  if (method) {
    if (!HTTP_METHODS.includes(method)) invalid("Invalid method");
    filter.method = method;
  }
  const outcome = text(query, "outcome");
  if (outcome) {
    if (!ACTIVITY_OUTCOMES.includes(outcome)) invalid("Invalid outcome");
    filter.outcome = outcome;
  }
  const statusCode = text(query, "statusCode");
  if (statusCode) {
    if (!/^[1-5]\d{2}$/.test(statusCode)) invalid("Invalid statusCode");
    filter.statusCode = Number(statusCode);
  }
  const actorId = text(query, "actorId");
  if (actorId) {
    if (!/^[a-f\d]{24}$/i.test(actorId)) invalid("Invalid actorId");
    filter.actorId = new mongoose.Types.ObjectId(actorId);
  }
  for (const [key, operator] of [["from", "$gte"], ["to", "$lte"]]) {
    const value = text(query, key, 40);
    if (value) {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) {
        invalid(`Invalid ${key}; use an ISO timestamp with a timezone`);
      }
      filter.createdAt ||= {};
      filter.createdAt[operator] = new Date(value);
    }
  }
  if (filter.createdAt?.$gte > filter.createdAt?.$lte) invalid("from must be before to");
  return { filter, page, limit, search: q };
}

export async function recordActivity(entry) {
  try {
    await ActivityLog.create(entry);
  } catch (error) {
    // Logging must not change an API response; failures remain visible to operators.
    console.error("Activity log persistence failed:", { requestId: entry.requestId, error: error.name });
  }
}

const actorPopulation = { path: "actorId", select: "name email role", populate: { path: "role", select: "name" } };

function withActor(log) {
  return { ...log, actorIdentifier: log.actorIdentifier || String(log.actorId?._id || ""),
    actorName: log.actorId?.name || (log.actorType === "user" ? "Deleted account" : "Anonymous"),
    actorEmail: log.actorId?.email || "",
    actorRole: log.actorId?.role?.name || "" };
}

export async function listActivityLogs({ filter, page, limit, search }) {
  if (search) {
    const users = await User.find({ name: filter.$or[0].path }).select("_id").lean();
    if (users.length) filter.$or.push({ actorId: { $in: users.map(user => user._id) } });
  }
  const [records, total, totalLogs] = await Promise.all([
    ActivityLog.find(filter).populate(actorPopulation).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    ActivityLog.countDocuments(filter),
    ActivityLog.countDocuments({ method: { $in: HTTP_METHODS } }),
  ]);
  const items = records.map(log => {
    const { requestBody, queryParams, requestHeaders, responseBody, userAgent, ...metadata } = log;
    return withActor(metadata);
  });
  const loadedSuccess = items.filter(log => log.outcome === "success").length;
  return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), actions: ACTIVITY_ACTIONS,
    summary: { totalLogs, loadedSuccess, loadedFailed: items.length - loadedSuccess, loadedRows: items.length } };
}

export async function getActivityLog(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) invalid("Invalid activity log ID");
  const log = await ActivityLog.findById(id)
    .select("+requestBody +queryParams +requestHeaders +responseBody +userAgent").populate(actorPopulation).lean();
  if (!log || !HTTP_METHODS.includes(log.method)) throw new ServiceError(404, { errors: [{ msg: "Activity log not found" }] });
  return withActor(log);
}

import ActivityLog from "../models/ActivityLog.js";
import AmendmentRequest from "../models/AmendmentRequest.js";
import ApprovedContent from "../models/ApprovedContent.js";
import Collaboration from "../models/Collaboration.js";
import ContactMessage from "../models/ContactMessage.js";
import MasterData from "../models/MasterData.js";
import MediaAsset from "../models/MediaAsset.js";
import Role from "../models/Role.js";
import Submission from "../models/Submission.js";
import SubmissionDraft from "../models/SubmissionDraft.js";
import User from "../models/User.js";
import { getStats } from "./admin.service.js";

const BREAKDOWNS = ["contentFileType", "culturalDomain", "accessTier", "country", "tribe", "language"];
const MONTHS = 12;
const DAYS = 30;

/** One row per period, oldest first, with zeros where the database has nothing. */
export function fillSeries(periods, rows, keys) {
  const filled = periods.map((period) => ({ period, ...Object.fromEntries(keys.map((key) => [key, 0])) }));
  const byPeriod = new Map(filled.map((row) => [row.period, row]));
  for (const { _id, count } of rows) {
    const row = byPeriod.get(_id.period);
    if (row && keys.includes(_id.key)) row[_id.key] += count;
  }
  return filled;
}

/** Largest first; everything past `limit` is folded into "Other", blanks into "Not set". */
export function topWithOther(rows, limit = 8) {
  const sorted = rows
    .map(({ _id, count }) => ({ name: _id || "Not set", count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit - 1).reduce((total, row) => total + row.count, 0);
  return [...sorted.slice(0, limit - 1), { name: "Other", count: rest }];
}

// Periods are UTC, matching how $dateToString formats the stored dates.
const monthsBack = (now) => Array.from({ length: MONTHS }, (_, i) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1 - i), 1)).toISOString().slice(0, 7));
const daysBack = (now) => Array.from({ length: DAYS }, (_, i) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (DAYS - 1 - i))).toISOString().slice(0, 10));

const countByPeriod = (Model, since, format, key) => Model.aggregate([
  { $match: { createdAt: { $gte: new Date(since) } } },
  { $group: { _id: { period: { $dateToString: { format, date: "$createdAt" } }, key }, count: { $sum: 1 } } },
]);

const topRecords = (field) => ApprovedContent.find({ [field]: { $gt: 0 } })
  .sort({ [field]: -1 }).limit(5).select("title views downloads").lean();

export async function getDashboard(now = new Date()) {
  const months = monthsBack(now);
  const days = daysBack(now);

  const [
    overview, submissionRows, userRows, activityRows, breakdownFacets, roleRows, roles,
    masterRows, mostViewed, mostDownloaded, amendments, drafts, mediaFiles, enquiries, collaborations, dailyRows,
  ] = await Promise.all([
    getStats(),
    countByPeriod(Submission, months[0], "%Y-%m", "$status"),
    countByPeriod(User, months[0], "%Y-%m", "people"),
    countByPeriod(ActivityLog, days[0], "%Y-%m-%d", { $cond: [{ $eq: ["$outcome", "success"] }, "success", "failed"] }),
    Submission.aggregate([{
      $facet: Object.fromEntries(BREAKDOWNS.map((field) => [field, [{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]])),
    }]),
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    Role.find().select("name").lean(),
    MasterData.aggregate([{ $group: { _id: "$type", count: { $sum: 1 } } }]),
    topRecords("views"),
    topRecords("downloads"),
    AmendmentRequest.countDocuments(),
    SubmissionDraft.countDocuments(),
    MediaAsset.countDocuments(),
    ContactMessage.countDocuments(),
    Collaboration.countDocuments(),
    countByPeriod(Submission, days[0], "%Y-%m-%d", "submissions"),
  ]);

  const roleNames = new Map(roles.map((role) => [String(role._id), role.name]));

  return {
    ...overview,
    submissionsByMonth: fillSeries(months, submissionRows, ["approved", "pending", "rejected"]),
    submissionsByDay: fillSeries(days, dailyRows, ["submissions"]),
    usersByMonth: fillSeries(months, userRows, ["people"]),
    activityByDay: fillSeries(days, activityRows, ["success", "failed"]),
    breakdowns: Object.fromEntries(BREAKDOWNS.map((field) => [field, topWithOther(breakdownFacets[0]?.[field] || [])])),
    usersByRole: topWithOther(roleRows.map(({ _id, count }) => ({ _id: roleNames.get(String(_id)), count }))),
    masterCounts: Object.fromEntries(masterRows.map(({ _id, count }) => [_id, count])),
    mostViewed,
    mostDownloaded,
    totals: { roles: roles.length, amendments, drafts, mediaFiles, enquiries, collaborations },
  };
}

import mongoose from "mongoose";
import MasterData, { MASTER_TYPES } from "../models/MasterData.js";
import Submission from "../models/Submission.js";
import ApprovedContent from "../models/ApprovedContent.js";
import AmendmentRequest from "../models/AmendmentRequest.js";
import ContactMessage from "../models/ContactMessage.js";
import UserDetails from "../models/UserDetails.js";
import { MASTER_REFS } from "../models/shared/content.js";
import ServiceError from "../utils/ServiceError.js";
import { parseJsonField } from "../utils/sanitize.js";

const LABEL = {
  country: "country", state: "state or region", village: "village", tribe: "tribe or community",
  clan: "clan or sub-group", language: "language", culturalDomain: "cultural domain",
  keyword: "keyword", contentWarning: "content warning", enquiryType: "type of enquiry",
};
const ALL_REFS = [...MASTER_REFS.single, ...MASTER_REFS.multi];
// Only these may be cleared; the rest are required content fields.
const OPTIONAL = new Set(["villageId", "clanId", "languageId"]);
const typeOfIdField =Object.fromEntries(ALL_REFS.map(([, id, type]) => [id, type]));
const idFieldOfType = Object.fromEntries(MASTER_REFS.single.map(([, id, type]) => [type, id]));
const contentNameOf = Object.fromEntries(MASTER_REFS.single.map(([name, id]) => [id, name]));

// A user's profile location on UserDetails: [stored name field, id field, master type]. All optional.
export const PROFILE_REFS = [
  ["country", "countryId", "country"], ["state", "stateRegionId", "state"],
  ["tribe", "tribeId", "tribe"], ["village", "villageId", "village"],
];
const PROFILE_IDS = new Set(PROFILE_REFS.map(([, id]) => id));

const invalid = (type, list = false) =>
  new ServiceError(400, { errors: [{ msg: `Choose ${list ? "each" : "a"} ${LABEL[type]} from the list` }] });
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/** The request data without any master name or id field, so only resolved values can be stored. */
export function stripMasterFields(data) {
  const copy = { ...data };
  for (const [name, id] of ALL_REFS) {
    delete copy[name];
    delete copy[id];
  }
  return copy;
}

/**
 * Resolves the master ids present in `data` (single ids, or JSON arrays of ids) into id + name pairs.
 * Names sent by the client are never used. Each id must be an active entry of the right type, except a
 * value already saved on `previous`, and a state, village or clan must sit under the chosen parent.
 * Only fields whose id key is present are returned; "" or null clears an optional field.
 */
export async function resolveMasterRefs(data, previous = {}, { model = MasterData, optional = OPTIONAL } = {}) {
  const out = {};
  const ids = new Set();

  for (const [name, idField, type] of MASTER_REFS.single) {
    if (data[idField] === undefined) continue;
    const id = data[idField] === "" || data[idField] === null ? null : String(data[idField]);
    if (id ? !mongoose.isValidObjectId(id) : !optional.has(idField)) throw invalid(type);
    out[idField] = id;
    out[name] = id ? undefined : "";
    if (id) ids.add(id);
  }
  for (const [, idField, type] of MASTER_REFS.multi) {
    if (data[idField] === undefined) continue;
    const raw = typeof data[idField] === "string" ? parseJsonField(data[idField], idField) : data[idField];
    if (!Array.isArray(raw) || !raw.every((id) => mongoose.isValidObjectId(id))) throw invalid(type, true);
    out[idField] = [...new Set(raw.map(String))];
    out[idField].forEach((id) => ids.add(id));
  }

  const entries = ids.size ? await model.find({ _id: { $in: [...ids] } }).lean() : [];
  const byId = new Map(entries.map((entry) => [String(entry._id), entry]));
  const entryFor = (idField, id, list) => {
    const type = typeOfIdField[idField];
    const entry = byId.get(id);
    const alreadySaved = [previous[idField]].flat().some((saved) => sameId(saved, id));
    if (!entry || entry.type !== type || (entry.active === false && !alreadySaved)) throw invalid(type, list);
    return entry;
  };
  for (const [name, idField] of MASTER_REFS.single) {
    if (out[idField]) out[name] = entryFor(idField, out[idField], false).name;
  }
  for (const [name, idField] of MASTER_REFS.multi) {
    if (out[idField]) out[name] = out[idField].map((id) => entryFor(idField, id, true).name);
  }

  // A child must sit under its chosen parent (state in country, village in state, clan in tribe).
  for (const [type, { parent: parentType }] of Object.entries(MASTER_TYPES)) {
    const childField = idFieldOfType[type];
    const parentField = parentType && idFieldOfType[parentType];
    if (!parentField || !(childField in out || parentField in out)) continue;
    const childId = childField in out ? out[childField] : previous[childField];
    const parentId = parentField in out ? out[parentField] : previous[parentField];
    if (!childId) continue;
    const child = byId.get(String(childId)) ?? (await model.findById(childId).lean());
    if (!child || !sameId(child.parent, parentId)) {
      throw new ServiceError(400, { errors: [{ msg: `The ${LABEL[type]} is not part of the chosen ${LABEL[parentType]}` }] });
    }
  }
  return out;
}

/** Resolves profile location ids into UserDetails fields (ids plus names); any of them may be cleared. */
export async function resolveProfileRefs(data, previous = {}, { model = MasterData } = {}) {
  const sent = Object.fromEntries(PROFILE_REFS.filter(([, id]) => data[id] !== undefined).map(([, id]) => [id, data[id]]));
  const refs = await resolveMasterRefs(sent, previous, { model, optional: PROFILE_IDS });
  const out = {};
  for (const [name, id] of PROFILE_REFS) {
    if (id in refs) Object.assign(out, { [id]: refs[id], [name]: refs[contentNameOf[id]] });
  }
  return out;
}

/** The name of an active enquiry type, for the website contact form; a 400 error otherwise. */
export async function enquiryTypeName(id, { model = MasterData } = {}) {
  const entry = mongoose.isValidObjectId(id) ? await model.findById(id).lean() : null;
  if (!entry || entry.type !== "enquiryType" || entry.active === false) throw invalid("enquiryType");
  return entry.name;
}

/** Re-reads the display names of every linked master entry (e.g. after applying an older snapshot). */
export async function refreshMasterNames(document, { model = MasterData } = {}) {
  const ids = new Set();
  for (const [, idField] of MASTER_REFS.single) if (document[idField]) ids.add(String(document[idField]));
  for (const [, idField] of MASTER_REFS.multi) for (const id of document[idField] || []) ids.add(String(id));
  if (!ids.size) return document;
  const names = new Map((await model.find({ _id: { $in: [...ids] } }).select("name").lean()).map((e) => [String(e._id), e.name]));
  for (const [name, idField] of MASTER_REFS.single) {
    const fresh = document[idField] && names.get(String(document[idField]));
    if (fresh) document[name] = fresh;
  }
  for (const [name, idField] of MASTER_REFS.multi) {
    const list = document[idField] || [];
    if (list.length) document[name] = list.map((id, i) => names.get(String(id)) ?? document[name]?.[i]);
  }
  return document;
}

/** Whether any submission, published item, amendment, contact message or user profile links to this entry. */
export async function isMasterInUse(entryId, models = { Submission, ApprovedContent, AmendmentRequest, ContactMessage, UserDetails }) {
  const id = new mongoose.Types.ObjectId(String(entryId));
  const linksTo = (prefix = "") => ({ $or: ALL_REFS.map(([, idField]) => ({ [prefix + idField]: id })) });
  const checks = [
    models.Submission.exists(linksTo()),
    models.ApprovedContent.exists(linksTo()),
    models.AmendmentRequest.exists({ $or: [linksTo("proposedChanges.").$or, linksTo("currentApprovedSnapshot.").$or].flat() }),
    models.ContactMessage.exists({ enquiryTypeId: id }),
    models.UserDetails.exists({ $or: PROFILE_REFS.map(([, idField]) => ({ [idField]: id })) }),
  ];
  return (await Promise.all(checks)).some(Boolean);
}

// Rewrites each name in a parallel names array whose id matches the renamed entry.
const renamedList = (namesPath, idsPath, id, name) => ({
  $map: {
    input: { $range: [0, { $size: { $ifNull: [`$${idsPath}`, []] } }] },
    as: "i",
    in: {
      $cond: [
        { $eq: [{ $arrayElemAt: [`$${idsPath}`, "$$i"] }, id] },
        name,
        { $arrayElemAt: [{ $ifNull: [`$${namesPath}`, []] }, "$$i"] },
      ],
    },
  },
});

/**
 * Copies a master entry's new name onto every record linked to it: submissions, published items,
 * pending amendments, contact messages and user profiles. Saved revisions keep the name they were recorded with.
 */
export async function propagateMasterRename(entry, models = { Submission, ApprovedContent, AmendmentRequest, ContactMessage, UserDetails }) {
  const id = new mongoose.Types.ObjectId(String(entry._id));
  const { name, type } = entry;
  const writes = [];

  if (type === "enquiryType") {
    writes.push(models.ContactMessage.updateMany({ enquiryTypeId: id }, { $set: { enquiryType: name } }));
  }
  for (const [nameField, idField, refType] of PROFILE_REFS) {
    if (refType === type) writes.push(models.UserDetails.updateMany({ [idField]: id }, { $set: { [nameField]: name } }));
  }
  const targets = [
    [models.Submission, "", {}],
    [models.ApprovedContent, "", {}],
    [models.AmendmentRequest, "proposedChanges.", { status: "pending" }],
    [models.AmendmentRequest, "currentApprovedSnapshot.", { status: "pending" }],
  ];
  for (const [Model, prefix, scope] of targets) {
    for (const [nameField, idField, refType] of MASTER_REFS.single) {
      if (refType !== type) continue;
      writes.push(Model.updateMany({ ...scope, [prefix + idField]: id }, { $set: { [prefix + nameField]: name } }));
    }
    for (const [nameField, idField, refType] of MASTER_REFS.multi) {
      if (refType !== type) continue;
      writes.push(Model.updateMany(
        { ...scope, [prefix + idField]: id },
        [{ $set: { [prefix + nameField]: renamedList(prefix + nameField, prefix + idField, id, name) } }],
      ));
    }
  }
  await Promise.all(writes);
}

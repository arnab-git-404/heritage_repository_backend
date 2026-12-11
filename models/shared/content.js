import mongoose from "mongoose";
import { createHash } from "node:crypto";

// Shared snapshot shape. Optional fields preserve older records during migration.
// Submission validation remains responsible for completeness at the upload boundary.
export const consentSchema = new mongoose.Schema(
  {
    fileType: String,
    fileUrl: String,
    fileCloudinaryId: String,
    consentType: String,
    consentNames: String,
    consentDate: Date,
    permissionType: { type: [String], default: undefined },
    duration: String,
    digitalSignature: String,
  },
  { _id: false },
);

/**
 * Content fields chosen from a master list: [name field, id field, MasterData type].
 * The id is the link; the name is a display copy kept in step when the master entry is renamed.
 */
export const MASTER_REFS = {
  single: [
    ["country", "countryId", "country"],
    ["stateRegion", "stateRegionId", "state"],
    ["village", "villageId", "village"],
    ["tribe", "tribeId", "tribe"],
    ["clan", "clanId", "clan"],
    ["language", "languageId", "language"],
    ["culturalDomain", "culturalDomainId", "culturalDomain"],
  ],
  multi: [
    ["keywords", "keywordIds", "keyword"],
    ["contentWarnings", "contentWarningIds", "contentWarning"],
  ],
};

const { ObjectId } = mongoose.Schema.Types;

/** Schema paths for every master id, to add to each model that stores content. */
export const masterIdPaths = () => ({
  ...Object.fromEntries(MASTER_REFS.single.map(([, id]) => [id, { type: ObjectId, ref: "MasterData" }])),
  ...Object.fromEntries(MASTER_REFS.multi.map(([, id]) => [id, [{ type: ObjectId, ref: "MasterData" }]])),
});

export const contentSchema = new mongoose.Schema(
  {
    ...Object.fromEntries(MASTER_REFS.single.map(([, id]) => [id, ObjectId])),
    ...Object.fromEntries(MASTER_REFS.multi.map(([, id]) => [id, { type: [ObjectId], default: undefined }])),
    country: String,
    stateRegion: String,
    tribe: String,
    clan: String,
    village: String,
    culturalDomain: String,
    title: String,
    description: String,
    keywords: { type: [String], default: undefined },
    language: String,
    dateOfRecording: Date,
    culturalSignificance: String,
    contentFileType: String,
    contentUrl: String,
    contentCloudinaryId: String,
    consent: consentSchema,
    accessTier: String,
    contentWarnings: { type: [String], default: undefined },
    warningOtherText: String,
    translationFileUrl: String,
    translationCloudinaryId: String,
    backgroundInfo: String,
    verificationDocUrl: String,
    verificationCloudinaryId: String,
    ethicsAgreed: Boolean,
  },
  { _id: false, strict: "throw" },
);

const fields = Object.keys(contentSchema.paths);

export function contentSnapshot(value) {
  const source = value?.toObject ? value.toObject() : value;
  const snapshot = {};
  for (const field of fields) {
    if (source?.[field] !== undefined) snapshot[field] = source[field];
  }
  // Cast dates and strip subdocument IDs so hashing is stable across legacy/new documents.
  const cast = new mongoose.Document(snapshot, contentSchema).toObject();
  return JSON.parse(JSON.stringify(cast));
}

// Master values are identified by id, so renaming a master entry is not a content change:
// conflict checks and revision matching keep working after a spelling fix.
function identity(snapshot) {
  for (const [name, id] of MASTER_REFS.single) if (snapshot[id]) delete snapshot[name];
  for (const [name, id] of MASTER_REFS.multi) if (snapshot[id]?.length) delete snapshot[name];
  return snapshot;
}

export function contentHash(value) {
  return createHash("sha256")
    .update(JSON.stringify(identity(contentSnapshot(value))))
    .digest("hex");
}

// "", null, a missing value and [] all mean "not set", and key order is not a change.
function canonical(value) {
  // Nor are stray spaces at either end, or the CRLF line endings that multipart forms add.
  if (typeof value === "string") value = value.replace(/\r\n?/g, "\n").trim();
  if (value === "" || value === null || (Array.isArray(value) && value.length === 0)) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

/** Whether two values of a field mean the same, whether they came from a form or the database. */
export function sameFieldValue(field, before, after) {
  const read = (value) => {
    // File entries (contentFile, ...) are not content fields; their URLs are compared as they are.
    const cast = fields.includes(field) ? contentSnapshot({ [field]: value })[field] : value;
    return JSON.stringify(canonical(cast));
  };
  return read(before) === read(after);
}

/** Stored changes without the form artefacts that older amendment records saved as changes. */
export const realChanges = (changes = []) =>
  changes.filter((change) => !sameFieldValue(change.fieldName, change.oldValue, change.newValue));

export function applyContentSnapshot(document, value) {
  const snapshot = contentSnapshot(value);
  for (const field of fields) {
    if (document.schema.path(field) || document.schema.nested[field]) document.set(field, snapshot[field]);
  }
}

export function contentFiles(value) {
  const content = contentSnapshot(value);
  return [
    { url: content.contentUrl, publicId: content.contentCloudinaryId },
    {
      url: content.consent?.fileUrl,
      publicId: content.consent?.fileCloudinaryId,
    },
    {
      url: content.translationFileUrl,
      publicId: content.translationCloudinaryId,
    },
    {
      url: content.verificationDocUrl,
      publicId: content.verificationCloudinaryId,
    },
  ].filter((file) => file.url);
}

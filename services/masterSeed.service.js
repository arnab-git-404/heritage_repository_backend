import MasterData, { NAME_COLLATION } from "../models/MasterData.js";
import Submission from "../models/Submission.js";

// Starting values: the lists that used to be hardcoded in the forms and the reference API.
// After seeding, admins maintain them under Master & Configuration.
const DEFAULT_COUNTRIES = ["New Zealand", "Australia", "United States of America", "Norway", "Sweden", "India"];

const DEFAULT_STATES = {
  India: [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
    "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
    "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
  ],
};

const DEFAULT_INDIAN_VILLAGES = {
  Odisha: ["Bhitarkanika", "Chilika", "Raghurajpur", "Lanjigarh"],
  "West Bengal": ["Chilapata", "Raghunathpur"],
  Chhattisgarh: ["Bastar", "Kanker"],
  Jharkhand: ["Netarhat"],
  "Arunachal Pradesh": ["Ziro", "Daporijo"],
  Assam: ["Majuli"],
  Tripura: ["Korang"],
  Maharashtra: ["Jawhar", "Hirvewadi", "Dahanu", "Mendha Lekha"],
  Rajasthan: ["Piplantri", "Kumbhalgarh"],
  "Andhra Pradesh": ["Araku Valley"],
};

const DEFAULT_TRIBES = [
  "Angami", "Ao", "Sema (Sümi)", "Lotha", "Chakhesang", "Konyak", "Rengma", "Phom", "Chang", "Sangtam",
  "Khiamniungan", "Yimchunger", "Zeliang", "Pochury", "Mizo", "Khasi", "Garo", "Apatani", "Nyishi", "Lepcha",
  "Bhil", "Santhal", "Bodo", "Mishing",
];

const DEFAULT_CULTURAL_DOMAINS = [
  "Folk Song", "Folk Dance", "Folk Tale", "Ritual", "Material Culture", "Sacred Site", "Oral Narrative", "Other",
];

// "Other" lets a contributor describe a warning in their own words.
const DEFAULT_CONTENT_WARNINGS = ["Sacred object", "Deceased person", "Ritual context", "Other"];

const DEFAULT_REJECTION_REASONS = [
  "Consent document missing or unclear",
  "Description or context insufficient",
  "Media quality too low to preserve",
  "Culturally sensitive for the chosen access tier",
  "Duplicate of an existing submission",
  "Wrong category or location",
];

const DEFAULT_ENQUIRY_TYPES = [
  "General question",
  "Access request",
  "Takedown request",
  "Correction to a record",
  "Partnership or collaboration",
];

/**
 * Adds the default lists plus every place, tribe, language and domain already used by a submission,
 * so existing records stay filterable. Idempotent: names match case-insensitively and are never duplicated.
 */
export async function seedMasterData({ model = MasterData, submissions = Submission } = {}) {
  const ids = new Map();
  let added = 0;

  async function ensure(type, rawName, parent = null) {
    const name = typeof rawName === "string" ? rawName.trim() : "";
    if (!name || name.length > 120) return null;
    const key = `${type}|${parent ?? ""}|${name.toLowerCase()}`;
    if (!ids.has(key)) {
      const result = await model.findOneAndUpdate(
        { type, parent, name },
        { $setOnInsert: { type, parent, name } },
        { upsert: true, new: true, collation: NAME_COLLATION, includeResultMetadata: true },
      );
      if (!result.lastErrorObject?.updatedExisting) added++;
      ids.set(key, result.value._id);
    }
    return ids.get(key);
  }

  const places = DEFAULT_COUNTRIES.map((country) => [country]);
  for (const [country, states] of Object.entries(DEFAULT_STATES)) for (const state of states) places.push([country, state]);
  for (const [state, villages] of Object.entries(DEFAULT_INDIAN_VILLAGES)) for (const village of villages) places.push(["India", state, village]);
  const usedPlaces = await submissions.aggregate([{ $group: { _id: { country: "$country", state: "$stateRegion", village: "$village" } } }]);
  for (const { _id } of usedPlaces) places.push([_id.country, _id.state, _id.village]);

  for (const [country, state, village] of places) {
    const countryId = await ensure("country", country);
    const stateId = countryId && (await ensure("state", state, countryId));
    if (stateId) await ensure("village", village, stateId);
  }

  const fromSubmissions = { tribe: "tribe", language: "language", culturalDomain: "culturalDomain", keyword: "keywords", contentWarning: "contentWarnings" };
  for (const [type, defaults] of [
    ["tribe", DEFAULT_TRIBES],
    ["language", []],
    ["culturalDomain", DEFAULT_CULTURAL_DOMAINS],
    ["keyword", []],
    ["contentWarning", DEFAULT_CONTENT_WARNINGS],
    ["rejectionReason", DEFAULT_REJECTION_REASONS],
    ["enquiryType", DEFAULT_ENQUIRY_TYPES],
  ]) {
    const used = fromSubmissions[type] ? await submissions.distinct(fromSubmissions[type]) : [];
    for (const name of [...defaults, ...used]) await ensure(type, name);
  }

  // Clans sit under the tribe they were recorded with.
  const clans = await submissions.aggregate([
    { $match: { clan: { $type: "string", $ne: "" } } },
    { $group: { _id: { tribe: "$tribe", clan: "$clan" } } },
  ]);
  for (const { _id } of clans) {
    const tribeId = await ensure("tribe", _id.tribe);
    if (tribeId) await ensure("clan", _id.clan, tribeId);
  }

  return { added, total: ids.size };
}

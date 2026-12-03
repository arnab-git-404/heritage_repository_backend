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
  const used = await submissions.aggregate([{ $group: { _id: { country: "$country", state: "$stateRegion", village: "$village" } } }]);
  for (const { _id } of used) places.push([_id.country, _id.state, _id.village]);

  for (const [country, state, village] of places) {
    const countryId = await ensure("country", country);
    const stateId = countryId && (await ensure("state", state, countryId));
    if (stateId) await ensure("village", village, stateId);
  }

  for (const [type, defaults] of [["tribe", DEFAULT_TRIBES], ["language", []], ["culturalDomain", DEFAULT_CULTURAL_DOMAINS]]) {
    // Each master type has the same name as the submission field it fills.
    for (const name of [...defaults, ...(await submissions.distinct(type))]) await ensure(type, name);
  }

  return { added, total: ids.size };
}

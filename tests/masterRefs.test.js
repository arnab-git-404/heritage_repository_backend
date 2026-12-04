import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import {
  enquiryTypeName, propagateMasterRename, refreshMasterNames, resolveMasterRefs, resolveProfileRefs, stripMasterFields,
} from "../services/masterRefs.js";
import { contentHash } from "../models/shared/content.js";

const id = () => new mongoose.Types.ObjectId().toString();
const india = { _id: id(), type: "country", name: "India", parent: null };
const nagaland = { _id: id(), type: "state", name: "Nagaland", parent: india._id };
const kerala = { _id: id(), type: "state", name: "Kerala", parent: id() }; // under another country
const konyak = { _id: id(), type: "tribe", name: "Konyak", parent: null };
const ritual = { _id: id(), type: "culturalDomain", name: "Ritual", parent: null };
const retired = { _id: id(), type: "culturalDomain", name: "Retired domain", parent: null, active: false };
const harvest = { _id: id(), type: "keyword", name: "harvest", parent: null };
const dance = { _id: id(), type: "keyword", name: "dance", parent: null };
const takedown = { _id: id(), type: "enquiryType", name: "Takedown request", parent: null };
const entries = [india, nagaland, kerala, konyak, ritual, retired, harvest, dance, takedown];

const byId = (wanted) => entries.find((e) => e._id === String(wanted)) ?? null;
const model = {
  find: ({ _id }) => {
    const found = entries.filter((e) => _id.$in.includes(e._id));
    const query = { lean: async () => found, select: () => query };
    return query;
  },
  findById: (wanted) => ({ lean: async () => byId(wanted) }),
};
const resolve = (data, previous) => resolveMasterRefs(data, previous, { model });
const rejects400 = (promise) => assert.rejects(promise, (error) => error.statusCode === 400);

test("ids resolve to names and the client's own names are ignored", async () => {
  const data = {
    country: "Fake", countryId: india._id, stateRegionId: nagaland._id, tribeId: konyak._id,
    culturalDomainId: ritual._id, keywordIds: JSON.stringify([harvest._id, dance._id, harvest._id]), title: "Song",
  };
  const refs = await resolve(data);
  assert.equal(refs.country, "India");
  assert.equal(refs.stateRegion, "Nagaland");
  assert.deepEqual(refs.keywords, ["harvest", "dance"], "duplicate ids collapse");
  assert.deepEqual(refs.keywordIds, [harvest._id, dance._id]);
  const stored = { ...stripMasterFields(data), ...refs };
  assert.equal(stored.country, "India");
  assert.equal(stored.title, "Song");
});

test("wrong type, unknown, inactive and malformed ids are rejected", async () => {
  await rejects400(resolve({ countryId: konyak._id }));
  await rejects400(resolve({ countryId: id() }));
  await rejects400(resolve({ culturalDomainId: retired._id }));
  await rejects400(resolve({ countryId: "not-an-id" }));
  await rejects400(resolve({ keywordIds: JSON.stringify([harvest._id, ritual._id]) }));
});

test("a value already saved on the record stays valid after it is deactivated", async () => {
  const refs = await resolve({ culturalDomainId: retired._id }, { culturalDomainId: retired._id });
  assert.equal(refs.culturalDomain, "Retired domain");
});

test("a state must belong to the chosen country", async () => {
  await rejects400(resolve({ countryId: india._id, stateRegionId: kerala._id }));
  // Changing only the country must not leave the saved state under a different country.
  await rejects400(resolve({ countryId: india._id }, { countryId: id(), stateRegionId: kerala._id }));
});

test("only village, clan and language can be cleared", async () => {
  const refs = await resolve({ villageId: "", clanId: "" });
  assert.deepEqual([refs.village, refs.villageId, refs.clan, refs.clanId], ["", null, "", null]);
  await rejects400(resolve({ countryId: "" }));
  await rejects400(resolve({ culturalDomainId: "" }));
});

test("the content hash follows master ids, so a rename is not a content change", () => {
  const countryId = id();
  assert.equal(
    contentHash({ countryId, country: "Indai", title: "Song" }),
    contentHash({ countryId, country: "India", title: "Song" }),
  );
  assert.notEqual(contentHash({ country: "Indai", title: "Song" }), contentHash({ country: "India", title: "Song" }));
  assert.notEqual(contentHash({ countryId, title: "Song" }), contentHash({ countryId: id(), title: "Song" }));
});

test("names are re-read from the linked entries", async () => {
  const document = {
    countryId: india._id, country: "Indai",
    keywordIds: [harvest._id, dance._id], keywords: ["harvset", "dance"],
  };
  await refreshMasterNames(document, { model });
  assert.equal(document.country, "India");
  assert.deepEqual(document.keywords, ["harvest", "dance"]);
});

test("a rename is written to submissions, publications, pending amendments and messages", async () => {
  const calls = [];
  const fake = (label) => ({ updateMany: async (filter, update) => calls.push({ label, filter, update }) });
  const models = {
    Submission: fake("Submission"), ApprovedContent: fake("ApprovedContent"),
    AmendmentRequest: fake("AmendmentRequest"), ContactMessage: fake("ContactMessage"), UserDetails: fake("UserDetails"),
  };

  await propagateMasterRename({ _id: india._id, type: "country", name: "Bharat" }, models);
  assert.deepEqual(calls.map((c) => [c.label, Object.keys(c.update.$set)[0]]), [
    ["UserDetails", "country"],
    ["Submission", "country"],
    ["ApprovedContent", "country"],
    ["AmendmentRequest", "proposedChanges.country"],
    ["AmendmentRequest", "currentApprovedSnapshot.country"],
  ]);
  assert.equal(calls[3].filter.status, "pending", "reviewed amendments keep their history");

  calls.length = 0;
  await propagateMasterRename({ _id: harvest._id, type: "keyword", name: "Harvest" }, models);
  assert.equal(calls.length, 4);
  assert.ok(Array.isArray(calls[0].update), "list fields are rewritten with an update pipeline");

  calls.length = 0;
  await propagateMasterRename({ _id: takedown._id, type: "enquiryType", name: "Removal request" }, models);
  assert.deepEqual(calls.map((c) => c.label), ["ContactMessage"]);
});

test("profile location resolves to UserDetails fields, and every part can be cleared", async () => {
  const refs = await resolveProfileRefs(
    { countryId: india._id, stateRegionId: nagaland._id, tribeId: konyak._id, villageId: "", country: "Fake", bio: "x" },
    {}, { model },
  );
  assert.deepEqual(refs, {
    countryId: india._id, country: "India", stateRegionId: nagaland._id, state: "Nagaland",
    tribeId: konyak._id, tribe: "Konyak", villageId: null, village: "",
  });
  const cleared = await resolveProfileRefs({ countryId: "", stateRegionId: "", tribeId: null }, {}, { model });
  assert.deepEqual([cleared.country, cleared.state, cleared.tribe], ["", "", ""]);
  assert.deepEqual(await resolveProfileRefs({ bio: "only bio" }, {}, { model }), {});
  await rejects400(resolveProfileRefs({ countryId: india._id, stateRegionId: kerala._id }, {}, { model }));
  await rejects400(resolveProfileRefs({ tribeId: ritual._id }, {}, { model }));
});

test("an enquiry type must be an active enquiryType entry", async () => {
  assert.equal(await enquiryTypeName(takedown._id, { model }), "Takedown request");
  await rejects400(enquiryTypeName(ritual._id, { model }));
  await rejects400(enquiryTypeName("nope", { model }));
});

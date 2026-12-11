import assert from "node:assert/strict";
import { test } from "node:test";
import { seedMasterData } from "../services/masterSeed.service.js";

// In-memory stand-in honouring the case-insensitive {type, parent, name} uniqueness.
function fakeModel() {
  const rows = [];
  return {
    rows,
    async findOneAndUpdate({ type, parent, name }) {
      let row = rows.find((r) => r.type === type && r.parent === parent && r.name.toLowerCase() === name.toLowerCase());
      const updatedExisting = Boolean(row);
      if (!row) rows.push((row = { _id: `id${rows.length}`, type, parent, name }));
      return { value: row, lastErrorObject: { updatedExisting } };
    },
  };
}

const submissions = {
  // The seed runs two pipelines: distinct places, then (filtered by $match) distinct tribe/clan pairs.
  aggregate: async ([first]) => first.$match
    ? [{ _id: { tribe: "Konyak", clan: "Ang" } }, { _id: { tribe: "Sümi", clan: "Chishi" } }]
    : [
      { _id: { country: "India", state: "Nagaland", village: "Chi Village" } },
      { _id: { country: "india", state: "nagaland", village: "Longwa" } },
      { _id: { country: "Bhutan", state: "", village: "" } },
    ],
  distinct: async (field) => ({
    tribe: ["Konyak", "ao"],
    language: ["Nagamese"],
    culturalDomain: ["Sacred Site"],
    keywords: ["harvest", "Harvest"],
    contentWarnings: ["Deceased person", "Gender restricted"],
  })[field] ?? [],
};

test("seeding links the place hierarchy and merges values already used by submissions", async () => {
  const model = fakeModel();
  await seedMasterData({ model, submissions });
  const find = (type, name) => model.rows.find((r) => r.type === type && r.name === name);

  const india = find("country", "India");
  const nagaland = find("state", "Nagaland");
  assert.equal(nagaland.parent, india._id);
  assert.equal(find("village", "Chi Village").parent, nagaland._id);
  assert.equal(find("village", "Longwa").parent, nagaland._id, "case variants reuse the same parents");
  assert.ok(find("country", "Bhutan"), "a country used only by a submission is added");
  assert.equal(model.rows.filter((r) => r.type === "country" && r.name.toLowerCase() === "india").length, 1);
  assert.equal(model.rows.filter((r) => r.type === "tribe" && r.name.toLowerCase() === "ao").length, 1);
  assert.ok(find("language", "Nagamese"));
  assert.equal(model.rows.filter((r) => r.type === "culturalDomain").length, 8);

  const names = (type) => model.rows.filter((r) => r.type === type).map((r) => r.name);
  assert.deepEqual(names("keyword"), ["harvest"], "keywords are de-duplicated ignoring case");
  assert.deepEqual(names("contentWarning"), ["Sacred object", "Deceased person", "Ritual context", "Other", "Gender restricted"]);
  assert.equal(names("rejectionReason").length, 6);
  assert.equal(names("enquiryType").length, 5);
  assert.equal(find("clan", "Ang").parent, find("tribe", "Konyak")._id);
  assert.ok(find("tribe", "Sümi"), "a tribe known only through a clan is added");
});

test("running the seed again adds nothing", async () => {
  const model = fakeModel();
  const first = await seedMasterData({ model, submissions });
  const second = await seedMasterData({ model, submissions });
  assert.ok(first.added > 0);
  assert.equal(second.added, 0);
  assert.equal(second.total, first.total);
});

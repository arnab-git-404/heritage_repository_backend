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
  aggregate: async () => [
    { _id: { country: "India", state: "Nagaland", village: "Chi Village" } },
    { _id: { country: "india", state: "nagaland", village: "Longwa" } },
    { _id: { country: "Bhutan", state: "", village: "" } },
  ],
  distinct: async (field) => ({ tribe: ["Konyak", "ao"], language: ["Nagamese"], culturalDomain: ["Sacred Site"] })[field] ?? [],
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
});

test("running the seed again adds nothing", async () => {
  const model = fakeModel();
  const first = await seedMasterData({ model, submissions });
  const second = await seedMasterData({ model, submissions });
  assert.ok(first.added > 0);
  assert.equal(second.added, 0);
  assert.equal(second.total, first.total);
});

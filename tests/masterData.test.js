import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createMasterDataService } from "../services/masterData.service.js";

// In-memory stand-in for the MasterData model, enforcing the same case-insensitive unique index.
let rows;
let nextId;
const same = (a, b) => String(a ?? "") === String(b ?? "");
const clash = (row) => rows.some((r) => r._id !== row._id && r.type === row.type && same(r.parent, row.parent)
  && r.name.toLowerCase() === row.name.toLowerCase());
const doc = (row) => ({
  ...row,
  toObject: () => ({ ...row }),
  async save() {
    const next = { ...row, name: this.name, active: this.active };
    if (clash(next)) throw Object.assign(new Error("dup"), { code: 11000 });
    Object.assign(rows.find((r) => r._id === row._id), next);
    return doc(next);
  },
});
const matches = (filter) => (r) => Object.entries(filter).every(([key, value]) =>
  value && typeof value === "object" && "$ne" in value ? r[key] !== value.$ne : same(r[key], value));
const model = {
  exists: async (filter) => rows.some(matches(filter)),
  find: (filter) => ({ collation: () => ({ sort: () => ({ lean: async () => rows.filter(matches(filter)) }) }) }),
  // Supports only the child-count pipeline the service runs.
  async aggregate([{ $match: { type, parent } }]) {
    const counts = new Map();
    for (const r of rows) if (r.type === type && parent.$in.some((id) => same(id, r.parent))) counts.set(r.parent, (counts.get(r.parent) || 0) + 1);
    return [...counts].map(([_id, count]) => ({ _id, count }));
  },
  async create(entry) {
    const row = { _id: String(nextId++), ...entry };
    if (clash(row)) throw Object.assign(new Error("dup"), { code: 11000 });
    rows.push(row);
    return doc(row);
  },
  findById: async (id) => { const row = rows.find((r) => r._id === id); return row && doc(row); },
  async findByIdAndDelete(id) {
    const index = rows.findIndex((r) => r._id === id);
    return index === -1 ? null : rows.splice(index, 1)[0];
  },
};
let renamed;
let linked;
const service = createMasterDataService({
  model,
  connect: async () => {},
  onRename: async (entry) => { renamed.push(entry.name); },
  inUse: async (id) => linked.has(String(id)),
});
const status = (statusCode) => (error) => error.statusCode === statusCode;

beforeEach(() => {
  renamed = [];
  linked = new Set();
  rows = [];
  nextId = 1;
});

test("places nest country > state > village and reject the wrong parent", async () => {
  const india = await service.create({ type: "country", name: "India" });
  const odisha = await service.create({ type: "state", name: "Odisha", parent: india._id });
  await service.create({ type: "village", name: "Raghurajpur", parent: odisha._id });

  await assert.rejects(service.create({ type: "state", name: "Kerala" }), status(400));
  await assert.rejects(service.create({ type: "village", name: "X", parent: india._id }), status(400));
  await assert.rejects(service.create({ type: "tribe", name: "Santal", parent: india._id }), status(400));
  assert.deepEqual((await service.list({ type: "state", parent: india._id })).map((r) => r.name), ["Odisha"]);
  await service.create({ type: "country", name: "Norway" });
  const counts = Object.fromEntries((await service.list({ type: "country" })).map((r) => [r.name, r.childCount]));
  assert.deepEqual(counts, { India: 1, Norway: 0 });
  assert.equal((await service.list({ type: "state" }))[0].childCount, 1);
  assert.equal((await service.list({ type: "village" }))[0].childCount, undefined);
});

test("names are unique per type and parent, ignoring case", async () => {
  await service.create({ type: "tribe", name: "Santal" });
  await assert.rejects(service.create({ type: "tribe", name: "santal" }), status(409));
  await service.create({ type: "language", name: "Santal" });

  const bhil = await service.create({ type: "tribe", name: "Bhil" });
  await assert.rejects(service.update(bhil._id, { name: "SANTAL" }), status(409));
  assert.equal((await service.update(bhil._id, { name: "Bhili" })).name, "Bhili");
});

test("an entry with children cannot be deleted until they are", async () => {
  const india = await service.create({ type: "country", name: "India" });
  const odisha = await service.create({ type: "state", name: "Odisha", parent: india._id });

  await assert.rejects(service.remove(india._id), status(409));
  await service.remove(odisha._id);
  await service.remove(india._id);
  await assert.rejects(service.remove(india._id), status(404));
});

test("inactive entries stay listed for admins but are hidden from public lists", async () => {
  const ao = await service.create({ type: "tribe", name: "Ao" });
  await service.create({ type: "tribe", name: "Konyak", active: false });
  rows.push({ _id: "legacy", type: "tribe", name: "Lotha", parent: null }); // saved before `active` existed

  const admin = await service.list({ type: "tribe" });
  assert.deepEqual(admin.map((r) => [r.name, r.active]), [["Ao", true], ["Konyak", false], ["Lotha", true]]);
  assert.deepEqual((await service.list({ type: "tribe", activeOnly: true })).map((r) => r.name), ["Ao", "Lotha"]);

  const updated = await service.update(ao._id, { active: false });
  assert.equal(updated.active, false);
  assert.equal(updated.name, "Ao", "changing status keeps the name");
  assert.deepEqual((await service.list({ type: "tribe", activeOnly: true })).map((r) => r.name), ["Lotha"]);
});

test("a rename is pushed to linked records; a status change or same name is not", async () => {
  const entry = await service.create({ type: "tribe", name: "Santhal" });
  await service.update(entry._id, { name: "Santal" });
  await service.update(entry._id, { active: false });
  await service.update(entry._id, { name: "Santal" });
  assert.deepEqual(renamed, ["Santal"]);
});

test("an entry used by records cannot be deleted, only deactivated", async () => {
  const entry = await service.create({ type: "culturalDomain", name: "Ritual" });
  linked.add(entry._id);
  await assert.rejects(service.remove(entry._id), status(409));
  linked.clear();
  await service.remove(entry._id);
});

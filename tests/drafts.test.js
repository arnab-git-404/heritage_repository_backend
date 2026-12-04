import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { createDraftService } from "../services/drafts.service.js";

const id = () => new mongoose.Types.ObjectId().toString();

function setup() {
  const rows = [];
  class FakeDraft {
    constructor(data) { Object.assign(this, { _id: id(), files: {}, values: "{}", step: 1 }, data); }
    set(path, value) {
      if (typeof path === "object") return Object.assign(this, path);
      const [head, key] = path.split(".");
      this[head] = { ...this[head], [key]: value };
    }
    async save() { this.updatedAt = new Date(); if (!rows.includes(this)) rows.push(this); }
    static async findOne(filter) {
      return rows.find((row) => Object.entries(filter).every(([k, v]) => String(row[k]) === String(v))) ?? null;
    }
    static async deleteOne({ _id }) { rows.splice(rows.findIndex((row) => row._id === _id), 1); }
  }
  const uploads = [];
  const removed = [];
  const service = createDraftService({
    model: FakeDraft,
    connect: async () => {},
    upload: async (buffer, folder, name) => {
      uploads.push(folder);
      return { secure_url: `https://cdn/${uploads.length}/${name}`, public_id: `p${uploads.length}`, resource_type: "raw" };
    },
    removeFile: async ({ data }) => removed.push(data.publicId),
  });
  return { service, rows, uploads, removed };
}

const file = (name) => [{ buffer: Buffer.from("x"), originalname: name, mimetype: "application/pdf" }];
const rejectsWith = (status, promise) => assert.rejects(promise, (error) => error.statusCode === status);

test("the first step creates the draft and later steps patch it", async () => {
  const { service } = setup();
  const user = id();
  const { draft } = await service.create(user, { values: '{"title":"Song"}', step: "1" });
  assert.equal(draft.step, 1);
  assert.deepEqual(draft.files, {});

  const saved = await service.update(user, draft._id, { values: '{"title":"Song","description":"D"}', step: "2" },
    { contentFile: file("song.mp3") });
  assert.equal(saved.draft.step, 2);
  assert.equal(saved.draft.values, '{"title":"Song","description":"D"}');
  assert.deepEqual(saved.draft.files.content, { url: "https://cdn/1/song.mp3", name: "song.mp3" });
  assert.deepEqual((await service.current(user)).draft.files.content.name, "song.mp3");
});

test("one draft per user, and another user cannot reach it", async () => {
  const { service } = setup();
  const owner = id();
  const { draft } = await service.create(owner, { values: "{}" });
  await assert.rejects(service.create(owner, { values: "{}" }), (error) => error.statusCode === 409 && error.payload.draft._id === draft._id);
  await rejectsWith(404, service.update(id(), draft._id, { step: "2" }));
  await rejectsWith(404, service.remove(id(), draft._id));
  await rejectsWith(404, service.update(owner, "not-an-id", {}));
  assert.equal((await service.current(id())).draft, null);
});

test("replacing or discarding removes the draft's own uploads", async () => {
  const { service, rows, removed } = setup();
  const user = id();
  const { draft } = await service.create(user, { values: "{}" }, { consentFile: file("a.pdf") });
  await service.update(user, draft._id, {}, { consentFile: file("b.pdf") });
  assert.deepEqual(removed, ["p1"], "the replaced consent file is removed");
  await service.remove(user, draft._id);
  assert.deepEqual(removed, ["p1", "p2"]);
  assert.equal(rows.length, 0);
});

test("malformed values and steps are rejected", async () => {
  const { service } = setup();
  await rejectsWith(400, service.create(id(), { values: "[1]" }));
  await rejectsWith(400, service.create(id(), { values: "{oops" }));
  await rejectsWith(400, service.create(id(), { values: "{}", step: "99" }));
});

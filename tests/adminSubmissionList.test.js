import assert from "node:assert/strict";
import { test } from "node:test";
import { submissionListQuery } from "../services/admin.service.js";

test("domain, country and search narrow the admin submission list", () => {
  const { query, rankBy } = submissionListQuery({ status: "approved", culturalDomain: "Ritual", country: "India", search: "a.b" });
  assert.equal(query.status, "approved");
  assert.equal(query.culturalDomain, "Ritual");
  assert.equal(query.country, "India");
  assert.equal(query.$or[0].title.$regex, String.raw`a\.b`);
  assert.equal(rankBy, null);
});

test("empty or non-string filters are ignored", () => {
  const { query } = submissionListQuery({ status: "pending", culturalDomain: "", country: { $ne: "x" }, search: ["x"] });
  assert.deepEqual(query, { status: "pending" });
});

test("view and download ranking applies to approved items only", () => {
  assert.equal(submissionListQuery({ status: "approved", sortBy: "views" }).rankBy, "views");
  assert.equal(submissionListQuery({ status: "pending", sortBy: "downloads" }).rankBy, null);
  assert.throws(() => submissionListQuery({ status: "approved", sortBy: "title" }), { statusCode: 400 });
  assert.throws(() => submissionListQuery({ status: "deleted" }), { statusCode: 400 });
});

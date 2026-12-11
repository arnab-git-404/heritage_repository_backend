import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, escapeRegex, pageParams, parseJsonField } from "../utils/sanitize.js";
import ServiceError from "../utils/ServiceError.js";

test("escapeHtml neutralises markup in email text", () => {
  assert.equal(escapeHtml(`<b onclick="x">'&'</b>`), "&lt;b onclick=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/b&gt;");
  assert.equal(escapeHtml(undefined), "");
});

test("escapeRegex makes search input literal", () => {
  assert.ok(new RegExp(escapeRegex("a.b(c")).test("xa.b(cx"));
  assert.ok(!new RegExp(escapeRegex("a.b")).test("axb"));
});

test("pageParams clamps bad and huge values", () => {
  assert.deepEqual(pageParams("abc", "-5"), { page: 1, limit: 1, skip: 0 });
  assert.deepEqual(pageParams("3", "100000"), { page: 3, limit: 100, skip: 200 });
  assert.deepEqual(pageParams(undefined, undefined), { page: 1, limit: 20, skip: 0 });
});

test("parseJsonField returns 400 for malformed JSON", () => {
  assert.deepEqual(parseJsonField('["a"]'), ["a"]);
  assert.deepEqual(parseJsonField(["a"]), ["a"]);
  assert.throws(() => parseJsonField("{bad", "contentWarnings"), (e) => e instanceof ServiceError && e.statusCode === 400);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { fillSeries, topWithOther } from "../services/dashboard.service.js";

test("dashboard series keep empty periods and ignore unknown keys", () => {
  const rows = [
    { _id: { period: "2026-02", key: "approved" }, count: 3 },
    { _id: { period: "2026-02", key: "unknown" }, count: 9 },
    { _id: { period: "2025-01", key: "approved" }, count: 9 },
  ];
  assert.deepEqual(fillSeries(["2026-01", "2026-02"], rows, ["approved"]), [
    { period: "2026-01", approved: 0 },
    { period: "2026-02", approved: 3 },
  ]);
});

test("dashboard breakdowns fold the tail into Other without losing records", () => {
  const rows = [{ _id: "a", count: 1 }, { _id: null, count: 5 }, { _id: "b", count: 3 }, { _id: "c", count: 2 }];
  assert.deepEqual(topWithOther(rows, 3), [
    { name: "Not set", count: 5 },
    { name: "b", count: 3 },
    { name: "Other", count: 3 },
  ]);
});

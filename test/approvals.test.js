import test from "node:test";
import assert from "node:assert/strict";
import { ApprovalStore } from "../src/approvals.js";

test("approval chỉ được sử dụng một lần", () => {
  const store = new ApprovalStore({ ttlMs: 1_000, now: () => 100 });
  const id = store.create("check_in");

  assert.equal(store.consume(id).action, "check_in");
  assert.equal(store.consume(id), undefined);
});

test("approval hết hạn bị từ chối", () => {
  let now = 100;
  const store = new ApprovalStore({ ttlMs: 1_000, now: () => now });
  const id = store.create("check_out");
  now = 1_101;

  assert.equal(store.consume(id), undefined);
});

import test from "node:test";
import assert from "node:assert/strict";
import { dueActions, zonedDateParts } from "../src/scheduler.js";

const config = {
  timeZone: "Asia/Ho_Chi_Minh",
  workDays: [1, 2, 3, 4, 5],
  checkIn: { hour: 9, minute: 0 },
  checkOut: { hour: 18, minute: 0 },
  graceMinutes: 10
};

test("zonedDateParts đổi UTC sang giờ Việt Nam", () => {
  const parts = zonedDateParts(
    new Date("2026-07-29T02:03:00.000Z"),
    "Asia/Ho_Chi_Minh"
  );
  assert.equal(parts.dateKey, "2026-07-29");
  assert.equal(parts.weekday, 3);
  assert.equal(parts.minutes, 9 * 60 + 3);
});

test("đến 09:00 ngày làm việc thì sinh check-in", () => {
  const result = dueActions(new Date("2026-07-29T02:05:00.000Z"), config);
  assert.deepEqual(result, [
    { action: "check_in", key: "2026-07-29:check_in" }
  ]);
});

test("không gửi trùng cùng ngày và không gửi cuối tuần", () => {
  const sent = new Set(["2026-07-29:check_in"]);
  assert.deepEqual(
    dueActions(new Date("2026-07-29T02:05:00.000Z"), config, sent),
    []
  );
  assert.deepEqual(
    dueActions(new Date("2026-08-01T02:05:00.000Z"), config),
    []
  );
});

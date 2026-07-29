import test from "node:test";
import assert from "node:assert/strict";
import { statusFromControlText } from "../src/attendance.js";

test("đọc trạng thái từ nhãn nút ZSME", () => {
  assert.equal(statusFromControlText("Bắt đầu làm việc"), "checked_out");
  assert.equal(statusFromControlText("Kết thúc làm việc"), "checked_in");
  assert.equal(statusFromControlText("Rời đi"), "checked_in");
  assert.equal(statusFromControlText("Không rõ"), "unknown");
});

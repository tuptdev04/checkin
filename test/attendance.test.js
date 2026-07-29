import test from "node:test";
import assert from "node:assert/strict";
import {
  controlSelectorForAction,
  statusFromControlText
} from "../src/attendance.js";

test("đọc trạng thái từ nhãn nút ZSME", () => {
  assert.equal(statusFromControlText("Bắt đầu làm việc"), "checked_out");
  assert.equal(statusFromControlText("Kết thúc làm việc"), "checked_in");
  assert.equal(statusFromControlText("Rời đi"), "checked_in");
  assert.equal(statusFromControlText("Không rõ"), "unknown");
});

test("dùng đúng control riêng cho check-in và checkout", () => {
  assert.match(controlSelectorForAction("check_in"), /attendance\/log_time/);
  assert.match(
    controlSelectorForAction("check_out"),
    /attendance\/note_modal_form/
  );
  assert.throws(
    () => controlSelectorForAction("invalid"),
    /Thao tác chấm công không hợp lệ/
  );
});

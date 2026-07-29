import test from "node:test";
import assert from "node:assert/strict";
import {
  commandFromMessageText,
  MAIN_KEYBOARD
} from "../src/bot.js";

test("nút Telegram và slash command cùng định tuyến đúng", () => {
  assert.equal(commandFromMessageText("✅ Check-in"), "check_in");
  assert.equal(commandFromMessageText("/checkin"), "check_in");
  assert.equal(commandFromMessageText("🏁 Check-out"), "check_out");
  assert.equal(commandFromMessageText("/checkout"), "check_out");
  assert.equal(commandFromMessageText("📊 Trạng thái"), "status");
  assert.equal(commandFromMessageText("/status"), "status");
  assert.equal(commandFromMessageText("/start"), "help");
  assert.equal(commandFromMessageText("không rõ"), undefined);
});

test("bàn phím Telegram được giữ cố định", () => {
  assert.equal(MAIN_KEYBOARD.is_persistent, true);
  assert.equal(MAIN_KEYBOARD.resize_keyboard, true);
  assert.equal(MAIN_KEYBOARD.keyboard.flat().length, 3);
});

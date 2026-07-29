import test from "node:test";
import assert from "node:assert/strict";
import {
  AttendanceBot,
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

test("nút chính thực hiện chấm công ngay và cập nhật kết quả", async () => {
  const calls = [];
  const telegram = {
    async sendMessage(...args) {
      calls.push(["send", ...args]);
      return { message_id: 42 };
    },
    async editMessage(...args) {
      calls.push(["edit", ...args]);
    }
  };
  const attendance = {
    async perform(action) {
      calls.push(["perform", action]);
      return { changed: true, status: "checked_in" };
    }
  };
  const bot = new AttendanceBot({
    config: {
      telegram: { chatId: "123" },
      approvalTtlMs: 60_000,
      schedule: {
        timeZone: "Asia/Ho_Chi_Minh",
        workDays: [1, 2, 3, 4, 5],
        checkIn: { hour: 9, minute: 0 },
        checkOut: { hour: 18, minute: 0 },
        graceMinutes: 10,
        stateFile: "/tmp/zsme-bot-test-state.json"
      }
    },
    telegram,
    attendance
  });

  await bot.performNow("check_in");

  assert.deepEqual(calls[1], ["perform", "check_in"]);
  assert.equal(calls[2][0], "edit");
  assert.match(calls[2][3], /check-in thành công/);
});

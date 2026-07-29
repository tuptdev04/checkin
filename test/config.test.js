import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig, parseTime } from "../src/config.js";

test("parseTime đọc đúng giờ phút", () => {
  assert.deepEqual(parseTime("09:05", "TEST"), { hour: 9, minute: 5 });
  assert.throws(() => parseTime("25:00", "TEST"), /HH:mm/);
});

test("loadConfig dùng lịch mặc định ngày làm việc", () => {
  const config = loadConfig(
    {
      TELEGRAM_BOT_TOKEN: "token",
      TELEGRAM_CHAT_ID: "123"
    },
    "/tmp/zsme-test"
  );

  assert.deepEqual(config.schedule.workDays, [1, 2, 3, 4, 5]);
  assert.equal(config.schedule.timeZone, "Asia/Ho_Chi_Minh");
  assert.equal(config.zsme.headless, true);
});

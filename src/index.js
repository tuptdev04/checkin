import { loadConfig } from "./config.js";
import { TelegramClient } from "./telegram.js";
import { AttendanceClient } from "./attendance.js";
import { AttendanceBot } from "./bot.js";

const config = loadConfig();
const telegram = new TelegramClient(config.telegram.token);
const attendance = new AttendanceClient(config.zsme);
const bot = new AttendanceBot({ config, telegram, attendance });

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nNhận ${signal}, đang dừng bot…`);
  await bot.stop();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

bot.start().catch(async (error) => {
  console.error("Bot dừng vì lỗi:", error);
  await bot.stop();
  process.exitCode = 1;
});

import readline from "node:readline/promises";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import { loadConfig } from "../src/config.js";

const config = loadConfig(
  {
    ...process.env,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || "login-only",
    TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID || "login-only"
  },
  process.cwd()
);

await fs.mkdir(config.zsme.profileDir, { recursive: true, mode: 0o700 });
const context = await chromium.launchPersistentContext(config.zsme.profileDir, {
  headless: false,
  executablePath: config.zsme.executablePath,
  locale: "vi-VN",
  timezoneId: config.schedule.timeZone,
  viewport: { width: 1280, height: 900 }
});
const page = context.pages()[0] || (await context.newPage());
await page.goto(`${config.zsme.baseUrl}/dashboard`, {
  waitUntil: "domcontentloaded"
});

console.log("Đăng nhập ZSME trong cửa sổ vừa mở.");
const input = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});
await input.question("Khi đã thấy Dashboard, nhấn Enter để lưu phiên đăng nhập…");
input.close();
await context.close();
console.log("Đã lưu phiên trong .data/browser-profile.");

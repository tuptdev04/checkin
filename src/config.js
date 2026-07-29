import fs from "node:fs";
import path from "node:path";

const MAC_CHROME_PATH =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function required(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Thiếu biến môi trường ${name}. Hãy kiểm tra file .env.`);
  }
  return value;
}

function optional(env, name) {
  const value = env[name]?.trim();
  return value || undefined;
}

function positiveInteger(env, name, fallback) {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} phải là số nguyên dương.`);
  }
  return value;
}

export function parseTime(value, name) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) {
    throw new Error(`${name} phải có định dạng HH:mm.`);
  }
  return {
    hour: Number.parseInt(match[1], 10),
    minute: Number.parseInt(match[2], 10)
  };
}

function parseWorkDays(value) {
  const days = value.split(",").map((item) => Number.parseInt(item.trim(), 10));
  if (
    days.length === 0 ||
    days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
  ) {
    throw new Error("WORK_DAYS chỉ nhận các số 1-7, với 1 là Thứ 2.");
  }
  return [...new Set(days)];
}

export function loadConfig(env = process.env, cwd = process.cwd()) {
  const dataDir = path.resolve(cwd, env.DATA_DIR?.trim() || ".data");
  const configuredBrowserPath = optional(env, "BROWSER_EXECUTABLE_PATH");
  const browserExecutablePath =
    configuredBrowserPath ||
    (process.platform === "darwin" && fs.existsSync(MAC_CHROME_PATH)
      ? MAC_CHROME_PATH
      : undefined);

  return {
    telegram: {
      token: required(env, "TELEGRAM_BOT_TOKEN"),
      chatId: required(env, "TELEGRAM_CHAT_ID")
    },
    zsme: {
      baseUrl: (env.ZSME_BASE_URL?.trim() || "https://sme.myzens.net").replace(/\/+$/, ""),
      email: optional(env, "ZSME_EMAIL"),
      password: optional(env, "ZSME_PASSWORD"),
      profileDir: path.join(dataDir, "browser-profile"),
      executablePath: browserExecutablePath,
      headless: (env.HEADLESS?.trim() || "true").toLowerCase() !== "false"
    },
    schedule: {
      timeZone: env.TIME_ZONE?.trim() || "Asia/Ho_Chi_Minh",
      checkIn: parseTime(env.CHECK_IN_TIME?.trim() || "09:00", "CHECK_IN_TIME"),
      checkOut: parseTime(env.CHECK_OUT_TIME?.trim() || "18:00", "CHECK_OUT_TIME"),
      workDays: parseWorkDays(env.WORK_DAYS?.trim() || "1,2,3,4,5"),
      graceMinutes: positiveInteger(env, "SCHEDULE_GRACE_MINUTES", 10),
      stateFile: path.join(dataDir, "scheduler-state.json")
    },
    approvalTtlMs: positiveInteger(env, "APPROVAL_TTL_MINUTES", 30) * 60_000
  };
}

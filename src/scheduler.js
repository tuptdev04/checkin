import fs from "node:fs/promises";
import path from "node:path";

const WEEKDAY_TO_NUMBER = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7
};

export function zonedDateParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short"
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, value])
  );

  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAY_TO_NUMBER[parts.weekday],
    minutes: Number.parseInt(parts.hour, 10) * 60 + Number.parseInt(parts.minute, 10)
  };
}

function targetMinutes(time) {
  return time.hour * 60 + time.minute;
}

export function dueActions(date, config, alreadySent = new Set()) {
  const parts = zonedDateParts(date, config.timeZone);
  if (!config.workDays.includes(parts.weekday)) return [];

  const candidates = [
    ["check_in", config.checkIn],
    ["check_out", config.checkOut]
  ];

  return candidates
    .filter(([action, time]) => {
      const target = targetMinutes(time);
      const withinWindow =
        parts.minutes >= target && parts.minutes < target + config.graceMinutes;
      return withinWindow && !alreadySent.has(`${parts.dateKey}:${action}`);
    })
    .map(([action]) => ({
      action,
      key: `${parts.dateKey}:${action}`
    }));
}

export class AttendanceScheduler {
  constructor({ config, onDue, now = () => new Date(), intervalMs = 20_000 }) {
    this.config = config;
    this.onDue = onDue;
    this.now = now;
    this.intervalMs = intervalMs;
    this.sent = new Set();
    this.timer = undefined;
  }

  async start() {
    await this.loadState();
    await this.tick();
    this.timer = setInterval(() => {
      this.tick().catch((error) => {
        console.error("[scheduler]", error);
      });
    }, this.intervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async tick() {
    const due = dueActions(this.now(), this.config, this.sent);
    for (const item of due) {
      await this.onDue(item.action);
      this.sent.add(item.key);
      await this.saveState();
    }
    this.pruneOldKeys();
  }

  async loadState() {
    try {
      const data = JSON.parse(await fs.readFile(this.config.stateFile, "utf8"));
      this.sent = new Set(Array.isArray(data.sent) ? data.sent : []);
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.warn("[scheduler] Không đọc được state cũ:", error.message);
      }
    }
  }

  async saveState() {
    await fs.mkdir(path.dirname(this.config.stateFile), { recursive: true });
    const payload = JSON.stringify({ sent: [...this.sent] }, null, 2);
    await fs.writeFile(this.config.stateFile, payload, { mode: 0o600 });
  }

  pruneOldKeys() {
    if (this.sent.size <= 30) return;
    const newest = [...this.sent].sort().slice(-30);
    this.sent = new Set(newest);
  }
}

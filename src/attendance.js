import fs from "node:fs/promises";
import { chromium } from "playwright";

const CHECK_IN_CONTROL_SELECTOR =
  'a[data-act="ajax-request"][data-action-url$="/attendance/log_time"]';
const CHECK_OUT_CONTROL_SELECTOR =
  'a[data-act="ajax-modal"][data-action-url$="/attendance/note_modal_form"]';
const CONTROL_SELECTOR =
  `${CHECK_IN_CONTROL_SELECTOR}, ${CHECK_OUT_CONTROL_SELECTOR}`;
const CHECK_OUT_FORM_SELECTOR =
  '#ajaxModal form[action$="/attendance/log_time/0"]';

export function statusFromControlText(text) {
  const normalized = text.trim().toLocaleLowerCase("vi");
  if (normalized.includes("bắt đầu làm việc")) return "checked_out";
  if (
    normalized.includes("kết thúc làm việc") ||
    normalized.includes("rời đi")
  ) {
    return "checked_in";
  }
  return "unknown";
}

export function controlSelectorForAction(action) {
  if (action === "check_in") return CHECK_IN_CONTROL_SELECTOR;
  if (action === "check_out") return CHECK_OUT_CONTROL_SELECTOR;
  throw new Error(`Thao tác chấm công không hợp lệ: ${action}`);
}

export class AttendanceClient {
  constructor(config) {
    this.config = config;
    this.context = undefined;
    this.page = undefined;
    this.queue = Promise.resolve();
  }

  get dashboardUrl() {
    return `${this.config.baseUrl}/dashboard`;
  }

  runExclusive(operation) {
    const result = this.queue.then(operation, operation);
    this.queue = result.catch(() => {});
    return result;
  }

  getStatus() {
    return this.runExclusive(async () => {
      const page = await this.openDashboard();
      return this.readStatus(page);
    });
  }

  perform(action) {
    return this.runExclusive(async () => {
      const page = await this.openDashboard();
      const before = await this.readStatus(page);
      const expectedBefore = action === "check_in" ? "checked_out" : "checked_in";
      const expectedAfter = action === "check_in" ? "checked_in" : "checked_out";

      if (before === expectedAfter) {
        return { changed: false, status: before, reason: "already_done" };
      }
      if (before !== expectedBefore) {
        throw new Error(`Không xác định được trạng thái ZSME hiện tại (${before}).`);
      }

      const controlSelector = controlSelectorForAction(action);
      const control = page.locator(controlSelector);
      if ((await control.count()) !== 1) {
        throw new Error("Không tìm thấy duy nhất một nút chấm công trên ZSME.");
      }

      let responsePromise;
      if (action === "check_out") {
        await control.click();
        const form = page.locator(CHECK_OUT_FORM_SELECTOR);
        await form.waitFor({ state: "visible", timeout: 10_000 });
        if ((await form.count()) !== 1) {
          throw new Error("Không tìm thấy form xác nhận checkout của ZSME.");
        }
        const submit = form.getByRole("button", { name: "Lưu", exact: true });
        if ((await submit.count()) !== 1) {
          throw new Error("Không tìm thấy nút Lưu trong form checkout.");
        }
        responsePromise = page.waitForResponse(
          (response) => response.url().includes("/attendance/log_time"),
          { timeout: 15_000 }
        );
        await submit.click();
      } else {
        responsePromise = page.waitForResponse(
          (response) => response.url().includes("/attendance/log_time"),
          { timeout: 15_000 }
        );
        await control.click();
      }

      let response;
      try {
        response = await responsePromise;
      } catch {
        // Trạng thái sau cùng trên dashboard mới là nguồn xác nhận.
      }

      if (response && !response.ok()) {
        throw new Error(`ZSME trả về HTTP ${response.status()} khi chấm công.`);
      }

      const expectedControl =
        expectedAfter === "checked_in"
          ? page.locator(CHECK_OUT_CONTROL_SELECTOR)
          : page.locator(CHECK_IN_CONTROL_SELECTOR);
      try {
        await expectedControl.waitFor({ state: "visible", timeout: 10_000 });
      } catch {
        // Reload bên dưới sẽ phân biệt UI tải chậm với thao tác thực sự thất bại.
      }

      let after = await this.readStatus(page);
      if (after !== expectedAfter) {
        await page.reload({ waitUntil: "domcontentloaded" });
        after = await this.readStatus(page);
      }
      if (after !== expectedAfter) {
        throw new Error("ZSME chưa xác nhận trạng thái mới sau khi bấm.");
      }

      return { changed: true, status: after };
    });
  }

  async openDashboard() {
    await this.ensureBrowser();
    await this.page.goto(this.dashboardUrl, { waitUntil: "domcontentloaded" });

    if (new URL(this.page.url()).pathname.startsWith("/signin")) {
      await this.login();
    }
    if (!this.page.url().startsWith(this.dashboardUrl)) {
      await this.page.goto(this.dashboardUrl, { waitUntil: "domcontentloaded" });
    }
    return this.page;
  }

  async ensureBrowser() {
    if (this.context) return;
    await fs.mkdir(this.config.profileDir, { recursive: true, mode: 0o700 });
    this.context = await chromium.launchPersistentContext(this.config.profileDir, {
      headless: this.config.headless,
      executablePath: this.config.executablePath,
      locale: "vi-VN",
      timezoneId: "Asia/Ho_Chi_Minh",
      viewport: { width: 1280, height: 900 }
    });
    this.page = this.context.pages()[0] || (await this.context.newPage());
  }

  async login() {
    if (!this.config.email || !this.config.password) {
      throw new Error(
        "Phiên ZSME đã hết hạn. Chạy `npm run login` hoặc cấu hình ZSME_EMAIL/ZSME_PASSWORD."
      );
    }

    const email = this.page.getByRole("textbox", { name: "Email", exact: true });
    const password = this.page.locator('input[type="password"]');
    const submit = this.page.getByRole("button", {
      name: "Đăng nhập",
      exact: true
    });

    if (
      (await email.count()) !== 1 ||
      (await password.count()) !== 1 ||
      (await submit.count()) !== 1
    ) {
      throw new Error("Giao diện đăng nhập ZSME đã thay đổi.");
    }

    await email.fill(this.config.email);
    await password.fill(this.config.password);
    await Promise.all([
      this.page.waitForURL((url) => !url.pathname.startsWith("/signin"), {
        timeout: 20_000
      }),
      submit.click()
    ]);
  }

  async readStatus(page) {
    const control = page.locator(CONTROL_SELECTOR);
    try {
      await control.waitFor({ state: "visible", timeout: 10_000 });
    } catch {
      await page.reload({ waitUntil: "domcontentloaded" });
      await control.waitFor({ state: "visible", timeout: 10_000 });
    }
    if ((await control.count()) !== 1) {
      throw new Error("Không đọc được nút chấm công trên dashboard ZSME.");
    }
    return statusFromControlText(await control.innerText());
  }

  async close() {
    if (this.context) await this.context.close();
    this.context = undefined;
    this.page = undefined;
  }
}

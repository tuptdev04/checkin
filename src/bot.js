import { ApprovalStore } from "./approvals.js";
import { AttendanceScheduler } from "./scheduler.js";

const ACTION_LABELS = {
  check_in: "check-in",
  check_out: "check-out"
};

export const MAIN_KEYBOARD = {
  keyboard: [
    [{ text: "✅ Check-in" }, { text: "🏁 Check-out" }],
    [{ text: "📊 Trạng thái" }]
  ],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "Chọn thao tác chấm công"
};

export function commandFromMessageText(text = "") {
  const firstToken = text.trim().split(/\s+/, 1)[0].split("@", 1)[0];
  if (firstToken === "/checkin" || text.trim() === "✅ Check-in") {
    return "check_in";
  }
  if (firstToken === "/checkout" || text.trim() === "🏁 Check-out") {
    return "check_out";
  }
  if (firstToken === "/status" || text.trim() === "📊 Trạng thái") {
    return "status";
  }
  if (firstToken === "/start" || firstToken === "/help") {
    return "help";
  }
  return undefined;
}

function statusText(status) {
  if (status === "checked_in") return "đang làm việc";
  if (status === "checked_out") return "đang nghỉ làm";
  return "không xác định";
}

export class AttendanceBot {
  constructor({ config, telegram, attendance }) {
    this.config = config;
    this.telegram = telegram;
    this.attendance = attendance;
    this.approvals = new ApprovalStore({ ttlMs: config.approvalTtlMs });
    this.offset = 0;
    this.running = false;
    this.scheduler = new AttendanceScheduler({
      config: config.schedule,
      onDue: (action) => this.sendConfirmation(action, true)
    });
  }

  async start() {
    this.running = true;
    await this.telegram.call("deleteWebhook", { drop_pending_updates: false });
    await this.telegram.sendMessage(
      this.config.telegram.chatId,
      "🤖 Bot chấm công ZSME đã khởi động.\nChọn một nút bên dưới để thao tác.",
      MAIN_KEYBOARD
    );
    await this.scheduler.start();
    await this.poll();
  }

  async stop() {
    this.running = false;
    this.scheduler.stop();
    await this.attendance.close();
  }

  async poll() {
    while (this.running) {
      try {
        const updates = await this.telegram.getUpdates(this.offset);
        for (const update of updates) {
          this.offset = Math.max(this.offset, update.update_id + 1);
          await this.handleUpdate(update);
        }
      } catch (error) {
        console.error("[telegram]", error);
        await new Promise((resolve) => setTimeout(resolve, 3_000));
      }
    }
  }

  async handleUpdate(update) {
    if (update.callback_query) {
      await this.handleCallback(update.callback_query);
      return;
    }

    const message = update.message;
    if (!message || String(message.chat.id) !== String(this.config.telegram.chatId)) {
      return;
    }

    const command = commandFromMessageText(message.text);
    if (command === "check_in") {
      await this.performNow("check_in");
    } else if (command === "check_out") {
      await this.performNow("check_out");
    } else if (command === "status") {
      await this.sendStatus();
    } else if (command === "help") {
      await this.sendHelp();
    }
  }

  async sendHelp() {
    await this.telegram.sendMessage(
      this.config.telegram.chatId,
      [
        "Các lệnh:",
        "/status – kiểm tra trạng thái hiện tại",
        "/checkin – thực hiện check-in",
        "/checkout – thực hiện check-out",
        "",
        "Nút Check-in/Check-out thực hiện ngay sau một lần bấm.",
        "Bot luôn kiểm tra trạng thái trước để tránh thao tác lặp."
      ].join("\n"),
      MAIN_KEYBOARD
    );
  }

  async performNow(action) {
    const label = ACTION_LABELS[action];
    const progress = await this.telegram.sendMessage(
      this.config.telegram.chatId,
      `⏳ Đang thực hiện ${label} trên ZSME…`,
      MAIN_KEYBOARD
    );

    try {
      const result = await this.attendance.perform(action);
      const text = result.changed
        ? `✅ ${label} thành công. ZSME hiện ghi nhận bạn ${statusText(result.status)}.`
        : `ℹ️ Không cần thao tác: ZSME đã ở trạng thái ${statusText(result.status)}.`;
      await this.telegram.editMessage(
        this.config.telegram.chatId,
        progress.message_id,
        text
      );
    } catch (error) {
      await this.telegram.editMessage(
        this.config.telegram.chatId,
        progress.message_id,
        `❌ ${label} thất bại: ${error.message}`
      );
    }
  }

  async sendStatus() {
    try {
      const status = await this.attendance.getStatus();
      await this.telegram.sendMessage(
        this.config.telegram.chatId,
        `ZSME hiện ghi nhận bạn ${statusText(status)}.`
      );
    } catch (error) {
      await this.telegram.sendMessage(
        this.config.telegram.chatId,
        `⚠️ Không kiểm tra được ZSME: ${error.message}`
      );
    }
  }

  async sendConfirmation(action, scheduled) {
    const id = this.approvals.create(action);
    const label = ACTION_LABELS[action];
    const prefix = scheduled ? "Đến giờ" : "Yêu cầu";

    await this.telegram.sendMessage(
      this.config.telegram.chatId,
      `${prefix} ${label}. Bấm nút bên dưới để thực hiện ngay trên ZSME.`,
      {
        inline_keyboard: [
          [
            {
              text: `✅ ${label} ngay`,
              callback_data: `approve:${id}`
            },
            {
              text: "Bỏ qua",
              callback_data: `cancel:${id}`
            }
          ]
        ]
      }
    );
  }

  async handleCallback(query) {
    const chatId = query.message?.chat?.id;
    if (String(chatId) !== String(this.config.telegram.chatId)) {
      await this.telegram.answerCallback(query.id, "Không được phép.");
      return;
    }

    const [command, id] = (query.data || "").split(":");
    if (!id || !["approve", "cancel"].includes(command)) {
      await this.telegram.answerCallback(query.id, "Nút không hợp lệ.");
      return;
    }

    if (command === "cancel") {
      this.approvals.cancel(id);
      await this.telegram.answerCallback(query.id, "Đã bỏ qua.");
      await this.telegram.editMessage(
        chatId,
        query.message.message_id,
        "Đã bỏ qua yêu cầu chấm công."
      );
      return;
    }

    const approval = this.approvals.consume(id);
    if (!approval) {
      await this.telegram.answerCallback(query.id, "Yêu cầu đã hết hạn.");
      await this.telegram.editMessage(
        chatId,
        query.message.message_id,
        "Yêu cầu đã hết hạn hoặc đã được sử dụng."
      );
      return;
    }

    const label = ACTION_LABELS[approval.action];
    await this.telegram.answerCallback(query.id, `Đang ${label}…`);
    await this.telegram.editMessage(
      chatId,
      query.message.message_id,
      `⏳ Đang thực hiện ${label} trên ZSME…`
    );

    try {
      const result = await this.attendance.perform(approval.action);
      const text = result.changed
        ? `✅ ${label} thành công. ZSME hiện ghi nhận bạn ${statusText(result.status)}.`
        : `ℹ️ Không cần thao tác: ZSME đã ở trạng thái ${statusText(result.status)}.`;
      await this.telegram.editMessage(chatId, query.message.message_id, text);
    } catch (error) {
      await this.telegram.editMessage(
        chatId,
        query.message.message_id,
        `❌ ${label} thất bại: ${error.message}`
      );
    }
  }
}

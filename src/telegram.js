export class TelegramClient {
  constructor(token, fetchImpl = globalThis.fetch) {
    this.baseUrl = `https://api.telegram.org/bot${token}`;
    this.fetch = fetchImpl;
  }

  async call(method, payload = {}, { timeoutMs = 35_000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await this.fetch(`${this.baseUrl}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        throw new Error(
          `Telegram ${method} thất bại: ${result.description || response.status}`
        );
      }
      return result.result;
    } finally {
      clearTimeout(timer);
    }
  }

  getUpdates(offset) {
    return this.call(
      "getUpdates",
      {
        offset,
        timeout: 25,
        allowed_updates: ["message", "callback_query"]
      },
      { timeoutMs: 32_000 }
    );
  }

  sendMessage(chatId, text, replyMarkup) {
    return this.call("sendMessage", {
      chat_id: chatId,
      text,
      reply_markup: replyMarkup
    });
  }

  editMessage(chatId, messageId, text) {
    return this.call("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      reply_markup: { inline_keyboard: [] }
    });
  }

  answerCallback(callbackQueryId, text) {
    return this.call("answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      text
    });
  }
}

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
  throw new Error("Thiếu TELEGRAM_BOT_TOKEN trong .env.");
}

console.log("Hãy mở Telegram, nhắn /start cho bot, rồi chờ tối đa 30 giây…");

const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    timeout: 25,
    allowed_updates: ["message"]
  })
});
const payload = await response.json();
if (!payload.ok) {
  throw new Error(payload.description || "Không gọi được Telegram Bot API.");
}

const chats = new Map();
for (const update of payload.result) {
  const chat = update.message?.chat;
  if (chat) {
    chats.set(String(chat.id), {
      id: chat.id,
      type: chat.type,
      name: [chat.first_name, chat.last_name].filter(Boolean).join(" ")
    });
  }
}

if (chats.size === 0) {
  console.log("Chưa thấy tin nhắn. Nhắn /start cho bot rồi chạy lại lệnh này.");
} else {
  console.table([...chats.values()]);
  console.log("Dán id của private chat vào TELEGRAM_CHAT_ID trong .env.");
}

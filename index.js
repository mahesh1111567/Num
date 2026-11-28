require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");

const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });

// Simple In-Memory Rate Limiter (Per User: 5 requests / 60 seconds)
const userRequests = new Map();
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW = 60 * 1000;

function isRateLimited(userId) {
  const now = Date.now();
  const timestamps = (userRequests.get(userId) || []).filter(
    (time) => now - time < RATE_LIMIT_WINDOW
  );

  if (timestamps.length >= RATE_LIMIT_MAX) {
    userRequests.set(userId, timestamps);
    return true;
  }

  timestamps.push(now);
  userRequests.set(userId, timestamps);
  return false;
}

// /start command
bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "Namaste! Details dekhne ke liye koi bhi 10-digit mobile number bhejein ya `/lookup 9876543210` type karein.",
    { parse_mode: "Markdown" }
  );
});

// Lookup function
async function handleLookup(chatId, userId, number) {
  if (!/^\d{10}$/.test(number)) {
    return bot.sendMessage(chatId, "Kripya sirf 10 digit ka valid mobile number bhejein.");
  }

  if (isRateLimited(userId)) {
    return bot.sendMessage(chatId, "Bahut zyada requests. Kripya 1 minute baad try karein.");
  }

  const loadingMsg = await bot.sendMessage(chatId, "Data fetch ho raha hai...");

  try {
    const apiUrl = `${process.env.API_BASE_URL}?key=${encodeURIComponent(
      process.env.API_KEY
    )}&number=${encodeURIComponent(number)}`;

    const response = await fetch(apiUrl);
    if (!response.ok) {
      throw new Error("API response error");
    }

    const data = await response.json();

    if (data.success && data.result) {
      let replyText = "Search Result:\n\n";
      for (const [key, value] of Object.entries(data.result)) {
        const formattedKey = key
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
        const displayValue = value !== null && value !== "" ? value : "N/A";
        replyText += `${formattedKey}: ${displayValue}\n`;
      }

      await bot.editMessageText(replyText, {
        chat_id: chatId,
        message_id: loadingMsg.message_id,
      });
    } else {
      await bot.editMessageText("Koi result nahi mila.", {
        chat_id: chatId,
        message_id: loadingMsg.message_id,
      });
    }
  } catch (error) {
    console.error("Lookup Error:", error.message);
    await bot.editMessageText("Data fetch karne me error aaya. Baad me try karein.", {
      chat_id: chatId,
      message_id: loadingMsg.message_id,
    });
  }
}

// /lookup <number> command handler
bot.onText(/\/lookup\s+(\S+)/, (msg, match) => {
  handleLookup(msg.chat.id, msg.from.id, match[1].trim());
});

// Direct 10-digit message handler
bot.on("message", (msg) => {
  const text = (msg.text || "").trim();
  if (/^\d{10}$/.test(text)) {
    handleLookup(msg.chat.id, msg.from.id, text);
  }
});

console.log("Telegram Bot chal raha hai...");

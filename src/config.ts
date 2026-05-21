import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw || !raw.trim()) return fallback;

  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid number for environment variable ${name}: ${raw}`);
  }

  return value;
}

export const config = {
  youtubeApiKey: required("YOUTUBE_API_KEY"),
  youtubeVideoId: required("YOUTUBE_VIDEO_ID"),

  port: optionalNumber("PORT", 4000),
  corsOrigin: process.env.CORS_ORIGIN || "*",

  alertMinRecentCount: optionalNumber("ALERT_MIN_RECENT_COUNT", 2),
  alertWindowSeconds: optionalNumber("ALERT_WINDOW_SECONDS", 30),

  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN?.trim() || "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID?.trim() || "",

  fastTextBin: process.env.FASTTEXT_BIN?.trim() || "",
  fastTextModelPath: process.env.FASTTEXT_MODEL_PATH?.trim() || "",
  fastTextMinConfidence: optionalNumber("FASTTEXT_MIN_CONFIDENCE", 0.75)
};

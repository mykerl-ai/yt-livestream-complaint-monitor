import { config } from "../config.js";
import type { IssueState } from "../types.js";

export function isTelegramEnabled() {
  return Boolean(config.telegramBotToken && config.telegramChatId);
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export async function sendTelegramIssueAlert(issue: IssueState) {
  if (!isTelegramEnabled()) return;

  const samples = issue.samples
    .slice(0, 3)
    .map((sample) => `• ${escapeHtml(sample)}`)
    .join("\n");

  const text = [
    "🚨 <b>Critical livestream issue detected</b>",
    "",
    `<b>Category:</b> ${escapeHtml(issue.category)}`,
    `<b>Reports:</b> ${issue.recentCount} in the current alert window`,
    "",
    "<b>Samples:</b>",
    samples || "No samples available",
    "",
    "<b>Suggested action:</b>",
    escapeHtml(issue.suggestedAction)
  ].join("\n");

  const url = `https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({
      chat_id: config.telegramChatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true
    })
  });

  if (!res.ok) {
    const body = await res.text();
    console.warn("Telegram alert failed:", res.status, body);
  }
}

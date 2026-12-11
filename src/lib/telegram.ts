import "server-only";
import { config } from "./config";

/** Minimal Telegram Bot API client (no SDK). */

export type InlineButton = { text: string; callback_data?: string; url?: string };
export type Keyboard = InlineButton[][];

export type TgUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: string };
    from?: { id: number; first_name?: string; last_name?: string; username?: string };
    text?: string;
  };
  callback_query?: {
    id: string;
    from: { id: number; first_name?: string; username?: string };
    message?: { message_id: number; chat: { id: number } };
    data?: string;
  };
};

export class TelegramError extends Error {}

export async function tg<T = unknown>(method: string, body?: Record<string, unknown> | FormData, timeoutMs = 20_000): Promise<T> {
  const isForm = body instanceof FormData;
  const r = await fetch(`https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "content-type": "application/json" },
    body: isForm ? body : JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const j = (await r.json().catch(() => ({}))) as { ok: boolean; result: T; description?: string };
  if (!j.ok) throw new TelegramError(`${method}: ${j.description ?? r.status}`);
  return j.result;
}

const markup = (kb?: Keyboard) => (kb ? { reply_markup: { inline_keyboard: kb } } : {});

export const send = (chatId: number, text: string, kb?: Keyboard) =>
  tg<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...markup(kb),
  });

export const edit = (chatId: number, messageId: number, text: string, kb?: Keyboard) =>
  tg("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...markup(kb),
  }).catch(() => undefined); // "message is not modified" is fine

export async function sendPhoto(chatId: number, png: Buffer, caption: string, kb?: Keyboard) {
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("caption", caption);
  form.set("parse_mode", "HTML");
  if (kb) form.set("reply_markup", JSON.stringify({ inline_keyboard: kb }));
  form.set("photo", new Blob([new Uint8Array(png)], { type: "image/png" }), "pay.png");
  return tg<{ message_id: number }>("sendPhoto", form, 30_000);
}

export const editCaption = (chatId: number, messageId: number, caption: string, kb?: Keyboard) =>
  tg("editMessageCaption", { chat_id: chatId, message_id: messageId, caption, parse_mode: "HTML", ...markup(kb) }).catch(() => undefined);

export const answer = (id: string, text?: string) => tg("answerCallbackQuery", { callback_query_id: id, text }).catch(() => undefined);

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

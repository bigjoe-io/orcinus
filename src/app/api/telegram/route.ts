import { NextResponse } from "next/server";
import { handleUpdate } from "@/lib/bot";
import { config } from "@/lib/config";
import type { TgUpdate } from "@/lib/telegram";

/** Telegram webhook (TELEGRAM_MODE=webhook). Telegram signs requests with the secret token. */
export async function POST(req: Request) {
  if (config.TELEGRAM_MODE !== "webhook") return NextResponse.json({ ok: false }, { status: 404 });
  if (config.TELEGRAM_WEBHOOK_SECRET && req.headers.get("x-telegram-bot-api-secret-token") !== config.TELEGRAM_WEBHOOK_SECRET)
    return NextResponse.json({ ok: false }, { status: 401 });
  const update = (await req.json()) as TgUpdate;
  await handleUpdate(update).catch((e) => console.error("[telegram]", e));
  return NextResponse.json({ ok: true });
}

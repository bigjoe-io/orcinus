import "server-only";
import { handleUpdate } from "./bot";
import { invoiceChanged } from "./events";
import { config, telegramEnabled } from "./config";
import { detectPayment } from "./payments";
import { store } from "./store";
import { tg, type TgUpdate } from "./telegram";

/**
 * Background work for a long-running server (`next start`):
 *  - the payment watcher: every few seconds, look for payments to open invoices
 *  - the Telegram bot in polling mode (or register the webhook in webhook mode)
 */
const g = globalThis as unknown as { __orcinusStarted?: boolean };

export function startRuntime() {
  if (g.__orcinusStarted) return;
  g.__orcinusStarted = true;
  console.log(`[orcinus] runtime starting (${config.PUBLIC_URL})`);
  void watchLoop();
  if (telegramEnabled()) void (config.TELEGRAM_MODE === "webhook" ? registerWebhook() : pollLoop());
  else console.log("[orcinus] TELEGRAM_BOT_TOKEN not set: bot off");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function watchLoop() {
  for (;;) {
    try {
      await checkOpenInvoices();
    } catch (e) {
      console.error("[watcher]", (e as Error).message);
    }
    await sleep(6_000);
  }
}

export async function checkOpenInvoices(): Promise<number> {
  const open = await store.openInvoices();
  for (const inv of open) {
    const before = inv.status;
    const after = await detectPayment(inv);
    if (after.status !== before) {
      console.log(`[watcher] ${inv.id}: ${before} → ${after.status}`);
      await invoiceChanged(after, before);
    }
  }
  return open.length;
}

async function registerWebhook() {
  try {
    await tg("setWebhook", {
      url: `${config.PUBLIC_URL}/api/telegram`,
      secret_token: config.TELEGRAM_WEBHOOK_SECRET || undefined,
      allowed_updates: ["message", "callback_query"],
    });
    await setCommands();
    console.log("[bot] webhook registered");
  } catch (e) {
    console.error("[bot] setWebhook failed", (e as Error).message);
  }
}

async function setCommands() {
  await tg("setMyCommands", {
    commands: [
      { command: "charge", description: "Create a payment, e.g. /charge 15000 rice" },
      { command: "check", description: "Can I accept this token? (liquidity)" },
      { command: "sales", description: "Recent charges" },
      { command: "rates", description: "Live USDC rates" },
      { command: "wallet", description: "Where your money goes" },
      { command: "settings", description: "Currency and payouts" },
      { command: "api", description: "API key for developers" },
      { command: "help", description: "How Orca works" },
    ],
  }).catch(() => undefined);
}

async function pollLoop() {
  await tg("deleteWebhook", { drop_pending_updates: false }).catch(() => undefined);
  await setCommands();
  const me = await tg<{ username: string }>("getMe").catch(() => null);
  console.log(`[bot] polling as @${me?.username ?? "?"}`);
  for (;;) {
    try {
      const updates = await tg<TgUpdate[]>(
        "getUpdates",
        { offset: await store.telegramOffset(), timeout: 25, allowed_updates: ["message", "callback_query"] },
        35_000,
      );
      for (const u of updates) {
        await store.setTelegramOffset(u.update_id + 1);
        await handleUpdate(u).catch((e) => console.error("[bot] update", e));
      }
    } catch (e) {
      console.error("[bot] poll", (e as Error).message);
      await sleep(3_000);
    }
  }
}

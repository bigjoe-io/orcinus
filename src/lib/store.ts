import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config";
import type { Currency } from "./currencies";

/**
 * A small JSON store (merchants, invoices, bot conversations). One process
 * owns it; state lives on globalThis so route handlers and the background
 * bot/watcher share a single copy. Writes are atomic (temp file + rename).
 */

export type Settlement =
  | { type: "wallet"; address: string; created?: boolean }
  | { type: "bank"; address: string; bankName: string; bankCode: string; accountName: string; accountLast4: string };

export type Merchant = {
  id: string; // Telegram user id, or "demo"
  chatId: number | null;
  name: string;
  currency: Currency;
  settle: Settlement | null;
  createdAt: number;
};

export type InvoiceStatus = "pending" | "paid" | "expired" | "cancelled";

export type Invoice = {
  id: string;
  merchantId: string;
  merchantName: string;
  fiat: number;
  currency: Currency;
  note: string | null;
  usdc: number; // what the merchant receives
  usdcUnits: string; // bigint as string
  rate: number; // currency per USDC used to price it
  rateSource: "coingecko" | "paj";
  settleTo: string; // owner of the USDC account that receives it
  settleType: Settlement["type"];
  status: InvoiceStatus;
  createdAt: number;
  expiresAt: number;
  telegramMessageId?: number;
  /** What the last wallet asked to pay with (from the Solana Pay request). */
  attempt?: { account: string; mint: string; symbol: string; inAmount: number; at: number };
  paid?: {
    signature: string;
    payer: string | null;
    mint: string | null;
    symbol: string | null;
    amountIn: number | null;
    usdcReceived: number;
    at: number;
  };
};

export type Conversation = { step: string; data?: Record<string, string> };

type Db = {
  merchants: Record<string, Merchant>;
  invoices: Record<string, Invoice>;
  conversations: Record<string, Conversation>;
  telegramOffset: number;
};

const FILE = join(config.DATA_DIR, "orcinus.json");
const g = globalThis as unknown as { __orcinusDb?: Db };

function load(): Db {
  if (g.__orcinusDb) return g.__orcinusDb;
  let db: Db = { merchants: {}, invoices: {}, conversations: {}, telegramOffset: 0 };
  if (existsSync(FILE)) {
    try {
      db = { ...db, ...JSON.parse(readFileSync(FILE, "utf8")) };
    } catch (e) {
      console.error("[store] could not read", FILE, e);
    }
  }
  g.__orcinusDb = db;
  return db;
}

function save() {
  mkdirSync(config.DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(load(), null, 1));
  renameSync(tmp, FILE);
}

export const newId = (prefix: string, bytes = 8) => {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  return `${prefix}_${[...randomBytes(bytes * 2)].map((b) => alphabet[b % alphabet.length]).join("").slice(0, bytes + 4)}`;
};

export const store = {
  merchant: (id: string): Merchant | null => load().merchants[id] ?? null,
  saveMerchant(m: Merchant) {
    load().merchants[m.id] = m;
    save();
    return m;
  },

  invoice: (id: string): Invoice | null => load().invoices[id] ?? null,
  saveInvoice(inv: Invoice) {
    load().invoices[inv.id] = inv;
    save();
    return inv;
  },
  updateInvoice(id: string, patch: Partial<Invoice>) {
    const inv = load().invoices[id];
    if (!inv) return null;
    Object.assign(inv, patch);
    save();
    return inv;
  },
  invoicesFor: (merchantId: string, limit = 10) =>
    Object.values(load().invoices)
      .filter((i) => i.merchantId === merchantId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit),
  /** Invoices the watcher should still look at (pending, or expired in the last 2 hours: late payments still count). */
  openInvoices: () =>
    Object.values(load().invoices).filter(
      (i) => i.status === "pending" || (i.status === "expired" && Date.now() - i.expiresAt < 2 * 3600_000),
    ),

  conversation: (chatId: number): Conversation | null => load().conversations[String(chatId)] ?? null,
  setConversation(chatId: number, c: Conversation | null) {
    if (c) load().conversations[String(chatId)] = c;
    else delete load().conversations[String(chatId)];
    save();
  },

  telegramOffset: () => load().telegramOffset,
  setTelegramOffset(n: number) {
    load().telegramOffset = n;
    save();
  },
};

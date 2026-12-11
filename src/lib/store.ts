import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config";
import type { Currency } from "./currencies";

/**
 * Merchants, invoices and bot conversations.
 *
 * Two backends behind one async API:
 *  - Redis over HTTPS (Upstash / Vercel KV) when KV_REST_API_URL is set: for
 *    serverless hosts (Vercel), where there is no lasting disk.
 *  - A JSON file in DATA_DIR otherwise: for one long-running server (local,
 *    Render with a disk). State lives on globalThis so every module shares it.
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
  /** Developer API access. The key itself is never stored, only its SHA-256. */
  api?: { keyHash: string; keyHint: string; webhookUrl: string | null; webhookSecret: string; createdAt: number };
};

export type InvoiceStatus = "pending" | "paid" | "expired" | "cancelled";

/** A naira bank-transfer order (PAJ on-ramp): the customer pays this account, PAJ sends USDC to the merchant. */
export type BankOrder = {
  pajId: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  fiat: number;
  usdc: number;
  rate: number;
  status: "INIT" | "PROCESSING" | "COMPLETED" | "ERROR" | "PAID";
  createdAt: number;
};

export type Invoice = {
  id: string;
  merchantId: string;
  merchantName: string;
  fiat: number;
  currency: Currency;
  note: string | null;
  usdc: number; // what the merchant receives for a token payment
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
  bank?: BankOrder;
  /** Set for checkouts made through the developer API. */
  source?: "bot" | "api" | "demo";
  reference?: string | null;
  metadata?: Record<string, string> | null;
  redirectUrl?: string | null;
  /** Webhook deliveries by event, so each event is sent once. */
  webhooks?: Record<string, { at: number; ok: boolean; status: number | null }>;
  paid?: {
    method?: "token" | "bank";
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

export const newId = (prefix: string, bytes = 8) => {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  return `${prefix}_${[...randomBytes(bytes * 2)].map((b) => alphabet[b % alphabet.length]).join("").slice(0, bytes + 4)}`;
};

type Store = {
  merchant(id: string): Promise<Merchant | null>;
  saveMerchant(m: Merchant): Promise<Merchant>;
  invoice(id: string): Promise<Invoice | null>;
  saveInvoice(inv: Invoice): Promise<Invoice>;
  updateInvoice(id: string, patch: Partial<Invoice>): Promise<Invoice | null>;
  invoicesFor(merchantId: string, limit?: number): Promise<Invoice[]>;
  openInvoices(): Promise<Invoice[]>;
  conversation(chatId: number): Promise<Conversation | null>;
  setConversation(chatId: number, c: Conversation | null): Promise<void>;
  telegramOffset(): Promise<number>;
  setTelegramOffset(n: number): Promise<void>;
  merchantIdForKey(keyHash: string): Promise<string | null>;
  setKey(keyHash: string, merchantId: string | null): Promise<void>;
};

/** Pending, or expired in the last 2 hours (late payments still count). */
const isOpen = (i: Invoice) => i.status === "pending" || (i.status === "expired" && Date.now() - i.expiresAt < 2 * 3600_000);

/* ------------------------------------------------------------ file store */

type Db = {
  merchants: Record<string, Merchant>;
  invoices: Record<string, Invoice>;
  conversations: Record<string, Conversation>;
  telegramOffset: number;
  apiKeys?: Record<string, string>;
};

function fileStore(): Store {
  const FILE = join(config.DATA_DIR, "orcinus.json");
  const g = globalThis as unknown as { __orcinusDb?: Db };
  const load = (): Db => {
    if (g.__orcinusDb) return g.__orcinusDb;
    let db: Db = { merchants: {}, invoices: {}, conversations: {}, telegramOffset: 0 };
    if (existsSync(FILE)) {
      try {
        db = { ...db, ...JSON.parse(readFileSync(FILE, "utf8")) };
      } catch (e) {
        console.error("[store] could not read", FILE, e);
      }
    }
    return (g.__orcinusDb = db);
  };
  const save = () => {
    mkdirSync(config.DATA_DIR, { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(load(), null, 1));
    renameSync(tmp, FILE);
  };
  return {
    merchant: async (id) => load().merchants[id] ?? null,
    async saveMerchant(m) {
      load().merchants[m.id] = m;
      save();
      return m;
    },
    invoice: async (id) => load().invoices[id] ?? null,
    async saveInvoice(inv) {
      load().invoices[inv.id] = inv;
      save();
      return inv;
    },
    async updateInvoice(id, patch) {
      const inv = load().invoices[id];
      if (!inv) return null;
      Object.assign(inv, patch);
      save();
      return inv;
    },
    invoicesFor: async (merchantId, limit = 10) =>
      Object.values(load().invoices)
        .filter((i) => i.merchantId === merchantId)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit),
    openInvoices: async () => Object.values(load().invoices).filter(isOpen),
    conversation: async (chatId) => load().conversations[String(chatId)] ?? null,
    async setConversation(chatId, c) {
      if (c) load().conversations[String(chatId)] = c;
      else delete load().conversations[String(chatId)];
      save();
    },
    telegramOffset: async () => load().telegramOffset,
    async setTelegramOffset(n) {
      load().telegramOffset = n;
      save();
    },
    merchantIdForKey: async (h) => load().apiKeys?.[h] ?? null,
    async setKey(h, merchantId) {
      const db = load();
      db.apiKeys ??= {};
      if (merchantId) db.apiKeys[h] = merchantId;
      else delete db.apiKeys[h];
      save();
    },
  };
}

/* ----------------------------------------------------------- redis store */

function redisStore(url: string, token: string): Store {
  const P = "orcinus-pay:"; // shares a Redis database with other apps safely
  async function cmd<T = unknown>(...args: (string | number)[]): Promise<T> {
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json()) as { result?: T; error?: string };
    if (j.error) throw new Error(`Redis: ${j.error}`);
    return j.result as T;
  }
  const getJson = async <T>(key: string) => {
    const v = await cmd<string | null>("GET", P + key);
    return v ? (JSON.parse(v) as T) : null;
  };
  const setJson = (key: string, v: unknown, ttlSec?: number) =>
    ttlSec ? cmd("SET", P + key, JSON.stringify(v), "EX", ttlSec) : cmd("SET", P + key, JSON.stringify(v));

  const s: Store = {
    merchant: (id) => getJson<Merchant>(`m:${id}`),
    async saveMerchant(m) {
      await setJson(`m:${m.id}`, m);
      return m;
    },
    invoice: (id) => getJson<Invoice>(`inv:${id}`),
    async saveInvoice(inv) {
      await setJson(`inv:${inv.id}`, inv);
      await cmd("LPUSH", `${P}minv:${inv.merchantId}`, inv.id);
      await cmd("LTRIM", `${P}minv:${inv.merchantId}`, 0, 199);
      if (isOpen(inv)) await cmd("SADD", `${P}open`, inv.id);
      return inv;
    },
    async updateInvoice(id, patch) {
      const inv = await s.invoice(id);
      if (!inv) return null;
      Object.assign(inv, patch);
      await setJson(`inv:${id}`, inv);
      if (!isOpen(inv)) await cmd("SREM", `${P}open`, id);
      return inv;
    },
    async invoicesFor(merchantId, limit = 10) {
      const ids = await cmd<string[]>("LRANGE", `${P}minv:${merchantId}`, 0, limit - 1);
      const list = await Promise.all(ids.map((id) => s.invoice(id)));
      return list.filter((i): i is Invoice => Boolean(i));
    },
    async openInvoices() {
      const ids = await cmd<string[]>("SMEMBERS", `${P}open`);
      const list = (await Promise.all(ids.map((id) => s.invoice(id)))).filter((i): i is Invoice => Boolean(i));
      const closed = list.filter((i) => !isOpen(i)).map((i) => i.id);
      if (closed.length) await cmd("SREM", `${P}open`, ...closed);
      return list.filter(isOpen);
    },
    conversation: (chatId) => getJson<Conversation>(`conv:${chatId}`),
    async setConversation(chatId, c) {
      if (c) await setJson(`conv:${chatId}`, c, 3600);
      else await cmd("DEL", `${P}conv:${chatId}`);
    },
    telegramOffset: async () => Number((await cmd<string | null>("GET", `${P}tgoffset`)) ?? 0),
    async setTelegramOffset(n) {
      await cmd("SET", `${P}tgoffset`, n);
    },
    merchantIdForKey: (h) => cmd<string | null>("GET", `${P}key:${h}`),
    async setKey(h, merchantId) {
      if (merchantId) await cmd("SET", `${P}key:${h}`, merchantId);
      else await cmd("DEL", `${P}key:${h}`);
    },
  };
  return s;
}

const KV_URL = process.env.KV_REST_API_URL?.trim();
const KV_TOKEN = process.env.KV_REST_API_TOKEN?.trim();

export const store: Store = KV_URL && KV_TOKEN ? redisStore(KV_URL, KV_TOKEN) : fileStore();
export const storeKind = KV_URL && KV_TOKEN ? "redis" : "file";

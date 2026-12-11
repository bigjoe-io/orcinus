import "server-only";
import { createHash, randomBytes } from "node:crypto";
import bs58 from "bs58";
import { NextResponse } from "next/server";
import { config } from "./config";
import { bankTransferAvailable, checkoutUrl, solanaPayUrl } from "./payments";
import { store, type Invoice, type Merchant } from "./store";

/**
 * Developer API: key auth, the public checkout object, and error responses.
 * Keys look like sk_live_… and are shown once; only their SHA-256 is stored.
 */

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Issues a new key (and webhook secret if there is none), revoking the old key. */
export async function issueKey(m: Merchant): Promise<{ key: string; merchant: Merchant }> {
  const key = `sk_live_${bs58.encode(randomBytes(24))}`;
  if (m.api?.keyHash) await store.setKey(m.api.keyHash, null);
  const keyHash = hashKey(key);
  await store.setKey(keyHash, m.id);
  const merchant = await store.saveMerchant({
    ...m,
    api: {
      keyHash,
      keyHint: key.slice(-4),
      webhookUrl: m.api?.webhookUrl ?? null,
      webhookSecret: m.api?.webhookSecret ?? `whsec_${randomBytes(24).toString("hex")}`,
      createdAt: Date.now(),
    },
  });
  return { key, merchant };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public type: string,
    message: string,
  ) {
    super(message);
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
};

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: CORS });
export const preflight = () => new NextResponse(null, { status: 204, headers: CORS });

export function fail(e: unknown) {
  if (e instanceof ApiError) return json({ error: { type: e.type, message: e.message } }, e.status);
  const msg = (e as Error)?.message ?? "Something went wrong";
  console.error("[api]", msg);
  return json({ error: { type: "api_error", message: msg } }, 500);
}

/** Wraps a handler: turns thrown ApiErrors into JSON error responses. */
export const handle =
  <A extends unknown[]>(fn: (...a: A) => Promise<Response>) =>
  async (...a: A) => {
    try {
      return await fn(...a);
    } catch (e) {
      return fail(e);
    }
  };

/** The merchant behind `Authorization: Bearer sk_live_…`. */
export async function authenticate(req: Request): Promise<Merchant> {
  const h = req.headers.get("authorization") ?? "";
  const key = h.replace(/^Bearer\s+/i, "").trim();
  if (!key.startsWith("sk_")) throw new ApiError(401, "authentication_error", "Send your API key as `Authorization: Bearer sk_live_…`. Get one from @" + (config.TELEGRAM_BOT_USERNAME || "OrcinusPayBot") + " with /api.");
  const id = await store.merchantIdForKey(hashKey(key));
  const m = id ? await store.merchant(id) : null;
  if (!m || m.api?.keyHash !== hashKey(key)) throw new ApiError(401, "authentication_error", "That API key is not valid. It may have been replaced: run /api in Orca for a new one.");
  return m;
}

/** Webhook URLs must be public https endpoints (no localhost or private networks). */
export function checkWebhookUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new ApiError(400, "invalid_request", "webhook_url must be a full URL, like https://example.com/orcinus/webhook");
  }
  const host = u.hostname.toLowerCase();
  const privateHost =
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    host.startsWith("[");
  if (u.protocol !== "https:" || privateHost || u.username || u.password)
    throw new ApiError(400, "invalid_request", "webhook_url must be a public https URL");
  return u.toString();
}

/** A checkout owned by this merchant, or 404. */
export async function ownCheckout(m: Merchant, id: string): Promise<Invoice> {
  const inv = await store.invoice(id);
  if (!inv || inv.merchantId !== m.id) throw new ApiError(404, "not_found", `No checkout ${id}`);
  return inv;
}

const iso = (t: number) => new Date(t).toISOString();

/** The checkout object returned by the API and sent in webhooks. */
export function checkoutObject(i: Invoice) {
  const bankOk = bankTransferAvailable(i);
  return {
    object: "checkout" as const,
    id: i.id,
    status: i.status,
    amount: i.fiat,
    currency: i.currency,
    description: i.note,
    reference: i.reference ?? null,
    metadata: i.metadata ?? {},
    usdc_amount: i.usdc,
    exchange_rate: i.rate,
    rate_source: i.rateSource,
    url: checkoutUrl(i.id),
    solana_pay_url: solanaPayUrl(i.id),
    qr_code_url: `${config.PUBLIC_URL}/api/v1/checkouts/${i.id}/qr`,
    payment_methods: bankOk ? ["solana_token", "bank_transfer"] : ["solana_token"],
    settlement: { type: i.settleType, address: i.settleTo, token: "USDC" },
    bank_transfer: i.bank
      ? {
          account_number: i.bank.accountNumber,
          account_name: i.bank.accountName,
          bank_name: i.bank.bankName,
          amount: i.bank.fiat,
          currency: "NGN",
          usdc_amount: i.bank.usdc,
          status: i.bank.status.toLowerCase(),
        }
      : null,
    payment: i.paid
      ? {
          method: i.paid.method === "bank" ? "bank_transfer" : "solana_token",
          signature: i.paid.signature.startsWith("paj:") ? null : i.paid.signature,
          explorer_url: i.paid.signature.startsWith("paj:") ? null : `https://solscan.io/tx/${i.paid.signature}`,
          payer: i.paid.payer,
          token_mint: i.paid.mint,
          token_symbol: i.paid.method === "bank" ? null : i.paid.symbol,
          amount_paid: i.paid.amountIn,
          usdc_received: i.paid.usdcReceived,
          paid_at: iso(i.paid.at),
        }
      : null,
    redirect_url: i.redirectUrl ?? null,
    created_at: iso(i.createdAt),
    expires_at: iso(i.expiresAt),
  };
}
export type CheckoutObject = ReturnType<typeof checkoutObject>;

/** Simple fixed-window rate limit per key, in memory (per server instance). */
const g = globalThis as unknown as { __rl?: Map<string, { n: number; t: number }> };
const rl = (g.__rl ??= new Map());
export function rateLimit(who: string, max = 60, windowMs = 60_000) {
  const now = Date.now();
  const e = rl.get(who);
  if (!e || now - e.t > windowMs) return void rl.set(who, { n: 1, t: now });
  if (++e.n > max) throw new ApiError(429, "rate_limited", `Too many requests: at most ${max} a minute.`);
}

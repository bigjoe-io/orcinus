import "server-only";
import { config } from "./config";

/**
 * PAJ Cash public API v2 (https://docs.paj.cash): USDC on Solana → Nigerian bank.
 *
 * Registering a bank account returns a permanent Solana address. Any USDC sent
 * to that address is paid out to the bank in naira, so a merchant who picks
 * "cash out to my bank" simply has their checkouts settle to that address.
 */
export class PajError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function v2<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}) {
  if (!config.PAJ_API_KEY) throw new PajError("Bank cash-out isn't switched on (PAJ_API_KEY missing)", 503);
  const r = await fetch(`${config.PAJ_API_URL}/pub/v2${path}`, {
    method: init.method ?? "GET",
    headers: { "Content-Type": "application/json", "x-api-key": config.PAJ_API_KEY },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as T & { message?: string | string[] };
  if (!r.ok) {
    const m = Array.isArray(j.message) ? j.message.join("; ") : j.message;
    if (r.status === 401) throw new PajError("The payout partner rejected Orcinus's API key", 502);
    throw new PajError(m ?? `PAJ ${path} failed (${r.status})`, r.status >= 500 ? 502 : r.status);
  }
  return j as T;
}

const g = globalThis as unknown as { __pajCache?: Map<string, { at: number; v: unknown }> };
const cache = (g.__pajCache ??= new Map());
async function cached<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.v as T;
  const v = await fn();
  cache.set(key, { at: Date.now(), v });
  return v;
}

export type PajBank = { id: string; code: string; name: string; country: string; logo?: string };

export const USDC_SOLANA_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export type PajTx = {
  id: string;
  status: "INIT" | "PROCESSING" | "COMPLETED" | "ERROR" | "PAID";
  signature: string | null;
  amount: number; // USDC
  fiatAmount: number;
  rate: number;
  recipient: string;
  accountNumber: string; // on-ramp: the account the customer pays into
  accountName: string;
  bank: string;
};

export type KycIdType = "BVN" | "NIN";
export type KycStatus = "OTP_SENT" | "VERIFIED" | "IN_REVIEW" | "DECLINED";
export type KycSession = {
  sessionId?: string;
  status: KycStatus;
  externalUserId: string;
  tier?: string;
  declineCode?: "ID_NOT_VERIFIED" | "ATTEMPTS_EXCEEDED" | "ALREADY_LINKED";
  expiresAt?: string;
  maskedPhone?: string;
};

export const paj = {
  /** Naira per 1 USD when cashing out (PAJ's off-ramp rate). */
  sellRate: (currency = "NGN") =>
    cached(`rate:${currency}`, 60_000, async () => {
      const r = await v2<{ offRampRate: { rate: number } }>(`/rate?currency=${currency}`);
      return r.offRampRate.rate;
    }),

  /** Nigerian banks with a name and code. */
  banks: () =>
    cached("banks", 60 * 60_000, async () => {
      const seen = new Set<string>();
      return (await v2<Partial<PajBank>[]>("/bank"))
        .filter((b): b is PajBank => typeof b.name === "string" && b.name.trim() !== "" && typeof b.code === "string" && b.code !== "")
        .filter((b) => !b.country || ["ng", "nigeria", "ngn"].includes(b.country.toLowerCase()))
        .filter((b) => (seen.has(b.code) ? false : (seen.add(b.code), true)))
        .map((b) => ({ ...b, name: b.name.trim() }));
    }),

  async searchBanks(query: string) {
    const q = query.toLowerCase().replace(/\s+bank$/, "").trim();
    const list = await paj.banks();
    const starts = list.filter((b) => b.name.toLowerCase().startsWith(q));
    const contains = list.filter((b) => !starts.includes(b) && b.name.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, 8);
  },

  /** Naira per 1 USD when buying USDC (PAJ's on-ramp rate). */
  buyRate: (currency = "NGN") =>
    cached(`buy:${currency}`, 60_000, async () => {
      const r = await v2<{ onRampRate: { rate: number } }>(`/rate?currency=${currency}`);
      return r.onRampRate.rate;
    }),

  /**
   * Bank-transfer checkout: PAJ returns an account to pay `fiat` naira into, and
   * sends the USDC it buys to `recipient` (the merchant's Solana address).
   */
  createOnramp: (p: { fiat: number; recipient: string; customer: string; reference: string; webhookURL?: string }) =>
    v2<PajTx>("/onramp", {
      method: "POST",
      body: {
        fiatAmount: p.fiat,
        currency: "NGN",
        recipient: p.recipient,
        mint: USDC_SOLANA_MINT,
        chain: "SOLANA",
        externalUserId: p.customer,
        referenceId: p.reference,
        ...(p.webhookURL ? { webhookURL: p.webhookURL } : {}),
      },
    }),

  /** Starts identity checks: PAJ sends a code by WhatsApp to the phone on the BVN/NIN record. */
  kycStart: (p: { customer: string; idType: KycIdType; idNumber: string }) =>
    v2<KycSession>("/kyc/sessions", {
      method: "POST",
      body: { externalUserId: p.customer, idType: p.idType, idNumber: p.idNumber, country: "NG" },
      timeoutMs: 45_000,
    }),

  kycVerify: (sessionId: string, otp: string) =>
    v2<KycSession>(`/kyc/sessions/${encodeURIComponent(sessionId)}/verify-otp`, { method: "POST", body: { otp } }),

  kycResend: (sessionId: string) =>
    v2<{ maskedPhone?: string; expiresAt?: string }>(`/kyc/sessions/${encodeURIComponent(sessionId)}/resend-otp`, { method: "POST" }),

  /** The customer's KYC record, or null if PAJ has never seen them. */
  customer: (customer: string) =>
    v2<{ externalUserId: string; status: KycStatus; tier?: string }>(`/customers/${encodeURIComponent(customer)}`).catch((e) => {
      if (e instanceof PajError && e.status === 404) return null;
      throw e;
    }),

  transaction: (id: string) => v2<PajTx>(`/transaction/${encodeURIComponent(id)}`),

  /**
   * Confirms the account with the bank and registers it (idempotent).
   * Returns the account name from the bank and the permanent Solana address that pays it.
   */
  registerBank: (bankCode: string, accountNumber: string) =>
    v2<{ id: string; accountName: string; accountNumber: string; bank: string; address: string }>("/bank-account", {
      method: "POST",
      body: { bankCode, accountNumber },
      timeoutMs: 45_000,
    }),
};

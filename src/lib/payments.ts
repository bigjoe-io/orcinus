import "server-only";
import { PublicKey } from "@solana/web3.js";
import { fiatPerUsdc, tokenMarket, tokenMarkets, type TokenMarket } from "./coingecko";
import { config, pajEnabled } from "./config";
import { CURRENCIES, type Currency } from "./currencies";
import { JupiterError, maxInUnits, quoteForUsdc, routeLabels, swapInstructions, type JupQuote } from "./jupiter";
import { paj, PajError } from "./paj";
import {
  buildSwapTransfer,
  buildUsdcTransfer,
  connection,
  holdingsOf,
  memoText,
  mintDecimals,
  usdcAccountOf,
} from "./solana";
import { newId, store, type Invoice, type Merchant } from "./store";
import { knownToken, STABLES, USDC_MINT, WSOL_MINT } from "./tokens";

/* ------------------------------------------------------------- invoices */

export type InvoiceOptions = {
  currency?: Currency;
  source?: Invoice["source"];
  reference?: string | null;
  metadata?: Record<string, string> | null;
  redirectUrl?: string | null;
  ttlMin?: number;
};

export async function createInvoice(m: Merchant, fiat: number, note: string | null, opts: InvoiceOptions = {}): Promise<Invoice> {
  if (!m.settle) throw new Error("Set where payments should go first");
  if (!(fiat > 0)) throw new Error("Amount must be more than zero");
  const currency = opts.currency ?? m.currency;

  // Bank payouts are priced at PAJ's cash-out rate so the full naira amount reaches the bank.
  let rate: number;
  let rateSource: Invoice["rateSource"] = "coingecko";
  if (m.settle.type === "bank" && currency === "NGN") {
    rate = await paj.sellRate("NGN");
    rateSource = "paj";
  } else {
    rate = (await fiatPerUsdc())[currency];
  }
  const usdc = Math.ceil((fiat / rate) * 100) / 100;
  if (usdc < 0.1) throw new Error(`That's under 0.10 USDC. Charge at least ${CURRENCIES[currency].symbol}${Math.ceil(rate * 0.1)}.`);
  if (m.settle.type === "bank" && usdc < 1) throw new Error(`Bank payouts start at 1 USDC (about ₦${Math.ceil(rate)}).`);

  const now = Date.now();
  return await store.saveInvoice({
    id: newId("inv"),
    merchantId: m.id,
    merchantName: m.name,
    fiat,
    currency,
    note: note?.slice(0, 120) || null,
    usdc,
    usdcUnits: String(Math.round(usdc * 1e6)),
    rate,
    rateSource,
    settleTo: m.settle.address,
    settleType: m.settle.type,
    status: "pending",
    createdAt: now,
    expiresAt: now + (opts.ttlMin ?? config.INVOICE_TTL_MIN) * 60_000,
    source: opts.source ?? "bot",
    reference: opts.reference ?? null,
    metadata: opts.metadata ?? null,
    redirectUrl: opts.redirectUrl ?? null,
  });
}

/** What the checkout page and wallets may see. Never the merchant's chat id. */
export function publicInvoice(i: Invoice) {
  return {
    id: i.id,
    merchantName: i.merchantName,
    fiat: i.fiat,
    currency: i.currency,
    note: i.note,
    usdc: i.usdc,
    rate: i.rate,
    rateSource: i.rateSource,
    settleType: i.settleType,
    status: i.status,
    createdAt: i.createdAt,
    expiresAt: i.expiresAt,
    paid: i.paid ?? null,
    redirectUrl: i.redirectUrl ?? null,
    bankTransfer: bankTransferAvailable(i),
    bank: i.bank
      ? {
          accountNumber: i.bank.accountNumber,
          accountName: i.bank.accountName,
          bankName: i.bank.bankName,
          fiat: i.bank.fiat,
          usdc: i.bank.usdc,
          status: i.bank.status,
        }
      : null,
  };
}

/** Naira bank transfer (PAJ on-ramp) is offered for NGN charges when PAJ is set up. */
export const bankTransferAvailable = (i: Invoice) => pajEnabled() && i.currency === "NGN";

/**
 * Bank-transfer checkout: ask PAJ for an account the customer pays the naira
 * price into. PAJ buys USDC with it and sends it to the merchant's address.
 * Reuses the order if one was already made for this invoice.
 */
export async function startBankTransfer(inv: Invoice, customer: string): Promise<Invoice> {
  if (inv.status !== "pending") throw new PayError(`This payment request is ${inv.status}`);
  if (Date.now() > inv.expiresAt) throw new PayError("This payment request has expired. Ask for a new one.");
  if (!bankTransferAvailable(inv)) throw new PayError("Bank transfer isn't available for this payment");
  if (inv.bank && inv.bank.status !== "ERROR") return inv;
  const tx = await paj.createOnramp({ fiat: inv.fiat, recipient: inv.settleTo, customer, reference: inv.id }).catch((e) => {
    // PAJ refuses orders for customers it doesn't know (404) or hasn't verified (403/400).
    if (e instanceof PajError && [400, 403, 404].includes(e.status) && /verif|customer|kyc/i.test(e.message)) throw new KycRequired();
    throw e;
  });
  const bank = {
    pajId: tx.id,
    accountNumber: tx.accountNumber,
    accountName: tx.accountName,
    bankName: tx.bank,
    fiat: tx.fiatAmount ?? inv.fiat,
    usdc: tx.amount,
    rate: tx.rate,
    status: tx.status ?? "INIT",
    createdAt: Date.now(),
  } satisfies NonNullable<Invoice["bank"]>;
  return (await store.updateInvoice(inv.id, { bank })) ?? { ...inv, bank };
}

/** Checks the PAJ order behind a bank-transfer checkout. */
async function detectBankPayment(inv: Invoice): Promise<Invoice> {
  if (!inv.bank) return inv;
  const tx = await paj.transaction(inv.bank.pajId).catch(() => null);
  if (!tx) return inv;
  if (tx.status === "COMPLETED" || tx.status === "PAID") {
    return (
      (await store.updateInvoice(inv.id, {
        status: "paid",
        bank: { ...inv.bank, status: tx.status, usdc: tx.amount ?? inv.bank.usdc },
        paid: {
          method: "bank",
          signature: tx.signature ?? `paj:${tx.id}`,
          payer: null,
          mint: null,
          symbol: "NGN (bank transfer)",
          amountIn: tx.fiatAmount ?? inv.bank.fiat,
          usdcReceived: tx.amount ?? inv.bank.usdc,
          at: Date.now(),
        },
      })) ?? inv
    );
  }
  if (tx.status !== inv.bank.status) return (await store.updateInvoice(inv.id, { bank: { ...inv.bank, status: tx.status } })) ?? inv;
  return inv;
}
export type PublicInvoice = ReturnType<typeof publicInvoice>;

export async function refreshExpiry(i: Invoice): Promise<Invoice> {
  const bankInFlight = i.bank && (i.bank.status === "PROCESSING" || i.bank.status === "PAID");
  if (i.status === "pending" && !bankInFlight && Date.now() > i.expiresAt) return await store.updateInvoice(i.id, { status: "expired" }) ?? i;
  return i;
}

export const solanaPayUrl = (invoiceId: string, mint?: string) =>
  `solana:${encodeURIComponent(`${config.PUBLIC_URL}/api/pay/${invoiceId}${mint ? `?token=${mint}` : ""}`)}`;
export const checkoutUrl = (invoiceId: string) => `${config.PUBLIC_URL}/pay/${invoiceId}`;

/* ---------------------------------------------------- liquidity guard */

export type Verdict = { level: "ok" | "warn" | "block"; reasons: string[] };

/**
 * Is this token safe to accept for this payment? Uses CoinGecko's pool
 * liquidity and 24h volume, and Jupiter's price impact for the exact size.
 */
export function assess(market: TokenMarket | null, paymentUsd: number, priceImpactPct: number | null, isStable: boolean): Verdict {
  const reasons: string[] = [];
  let level: Verdict["level"] = "ok";
  const block = (r: string) => ((level = "block"), reasons.push(r));
  const warn = (r: string) => (level === "ok" && (level = "warn"), reasons.push(r));

  if (!market) {
    block("CoinGecko has no market data for this token");
    return { level, reasons };
  }
  const needed = Math.max(config.MIN_LIQUIDITY_USD, paymentUsd * config.LIQUIDITY_MULTIPLE);
  if (!isStable && market.liquidityUsd < needed)
    block(`Only $${Math.round(market.liquidityUsd).toLocaleString()} of liquidity (needs $${Math.round(needed).toLocaleString()} for this payment)`);
  if (priceImpactPct !== null && priceImpactPct > config.MAX_PRICE_IMPACT_PCT)
    block(`Swapping would move the price ${priceImpactPct.toFixed(2)}% (limit ${config.MAX_PRICE_IMPACT_PCT}%)`);
  else if (priceImpactPct !== null && priceImpactPct > 1) warn(`Price impact ${priceImpactPct.toFixed(2)}%`);
  if (!isStable && market.volume24hUsd < 1000) warn(`Thin trading: $${Math.round(market.volume24hUsd).toLocaleString()} traded in 24h`);
  if (!reasons.length) reasons.push("Deep liquidity, low price impact");
  return { level, reasons };
}

/* --------------------------------------------------------------- quotes */

export type PayQuote = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  decimals: number;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  /** Expected and maximum amount the customer pays. */
  amountIn: number;
  maxAmountIn: number;
  priceImpactPct: number;
  route: string[];
  verdict: Verdict;
  quote: JupQuote | null; // null for direct USDC
};

const symbolOf = (mint: string, m: TokenMarket | null) => (mint === WSOL_MINT ? "SOL" : (knownToken(mint)?.symbol ?? m?.symbol ?? `${mint.slice(0, 4)}…`));

export async function quoteInvoice(inv: Invoice, mint: string, market?: TokenMarket | null): Promise<PayQuote> {
  const units = BigInt(inv.usdcUnits);
  if (mint === USDC_MINT) {
    const m = market === undefined ? await tokenMarket(USDC_MINT).catch(() => null) : market;
    return {
      mint,
      symbol: "USDC",
      name: "USD Coin",
      image: m?.image ?? null,
      decimals: 6,
      priceUsd: 1,
      liquidityUsd: m?.liquidityUsd ?? null,
      volume24hUsd: m?.volume24hUsd ?? null,
      amountIn: inv.usdc,
      maxAmountIn: inv.usdc,
      priceImpactPct: 0,
      route: ["Direct transfer"],
      verdict: { level: "ok", reasons: ["Paid in USDC, no swap needed"] },
      quote: null,
    };
  }

  const [m, decimals] = await Promise.all([market === undefined ? tokenMarket(mint) : Promise.resolve(market), mintDecimals(mint)]);
  const symbol = symbolOf(mint, m);
  const base = {
    mint,
    symbol,
    name: mint === WSOL_MINT ? "Solana" : (m?.name ?? symbol),
    image: m?.image ?? null,
    decimals,
    priceUsd: m?.priceUsd ?? null,
    liquidityUsd: m?.liquidityUsd ?? null,
    volume24hUsd: m?.volume24hUsd ?? null,
  };
  if (!m) {
    return { ...base, amountIn: 0, maxAmountIn: 0, priceImpactPct: 0, route: [], verdict: assess(null, inv.usdc, null, false), quote: null };
  }

  // Estimate from CoinGecko's onchain price, used if Jupiter has no exact-out route.
  const estimate = m.priceUsd ? BigInt(Math.ceil((inv.usdc / m.priceUsd) * 10 ** decimals)) : undefined;
  let q: JupQuote;
  try {
    q = await quoteForUsdc(mint, units, estimate);
  } catch (e) {
    const why = e instanceof JupiterError ? e.message : "no route";
    return {
      ...base,
      amountIn: 0,
      maxAmountIn: 0,
      priceImpactPct: 0,
      route: [],
      verdict: { level: "block", reasons: [`No swap route to USDC (${why})`] },
      quote: null,
    };
  }
  const impact = Math.abs(Number(q.priceImpactPct)) * 100;
  return {
    ...base,
    amountIn: Number(q.inAmount) / 10 ** decimals,
    maxAmountIn: Number(maxInUnits(q)) / 10 ** decimals,
    priceImpactPct: impact,
    route: routeLabels(q),
    verdict: assess(m, inv.usdc, impact, STABLES.has(mint)),
    quote: q,
  };
}

/* ------------------------------------------------- customer's holdings */

export type HoldingOption = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  amount: number;
  valueUsd: number | null;
  liquidityUsd: number | null;
  enough: boolean;
};

/** The tokens a wallet holds, valued with CoinGecko onchain prices, best payment options first. */
export async function holdingOptions(inv: Invoice, owner: string): Promise<HoldingOption[]> {
  const hs = await holdingsOf(owner);
  const markets = await tokenMarkets(hs.map((h) => h.mint)).catch(() => new Map<string, TokenMarket>());
  return hs
    .map((h) => {
      const m = markets.get(h.mint) ?? null;
      const valueUsd = h.mint === USDC_MINT ? h.amount : m?.priceUsd ? h.amount * m.priceUsd : null;
      return {
        mint: h.mint,
        symbol: symbolOf(h.mint, m),
        name: h.mint === WSOL_MINT ? "Solana" : (m?.name ?? symbolOf(h.mint, m)),
        image: m?.image ?? null,
        amount: h.amount,
        valueUsd,
        liquidityUsd: m?.liquidityUsd ?? null,
        enough: valueUsd !== null && valueUsd >= inv.usdc * 1.02,
      };
    })
    .filter((o) => o.valueUsd === null || o.valueUsd >= 0.01)
    .sort((a, b) => Number(b.enough) - Number(a.enough) || (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
}

/** "Pay with whatever I hold": USDC if there's enough, else the most liquid token that covers it. */
async function autoPick(inv: Invoice, owner: string): Promise<PayQuote> {
  const hs = await holdingsOf(owner);
  const units = BigInt(inv.usdcUnits);
  const usdc = hs.find((h) => h.mint === USDC_MINT);
  if (usdc && usdc.units >= units) return quoteInvoice(inv, USDC_MINT);

  const markets = await tokenMarkets(hs.map((h) => h.mint).filter((m) => m !== USDC_MINT));
  const candidates = hs
    .map((h) => ({ h, m: markets.get(h.mint) ?? null }))
    .filter(({ h, m }) => m?.priceUsd && h.amount * m.priceUsd >= inv.usdc * 1.03)
    .sort((a, b) => Number(STABLES.has(b.h.mint)) - Number(STABLES.has(a.h.mint)) || b.m!.liquidityUsd - a.m!.liquidityUsd)
    .slice(0, 4);
  for (const { h, m } of candidates) {
    const q = await quoteInvoice(inv, h.mint, m).catch(() => null);
    if (q && q.verdict.level !== "block" && BigInt(Math.ceil(q.maxAmountIn * 10 ** q.decimals)) <= h.units) return q;
  }
  throw new PayError("This wallet doesn't hold enough of a liquid token to cover the payment");
}

export class PayError extends Error {}
/** The customer must verify their ID (BVN/NIN) before a bank transfer. */
export class KycRequired extends PayError {
  constructor() {
    super("Verify your ID once to pay by bank transfer");
  }
}

/** Builds the transaction a wallet signs (Solana Pay transaction request). */
export async function buildPayment(inv: Invoice, account: string, mint: string | "auto") {
  if (inv.status === "paid") throw new PayError("This invoice is already paid");
  if (inv.status === "cancelled") throw new PayError("This invoice was cancelled");
  if (Date.now() > inv.expiresAt) throw new PayError("This invoice has expired. Ask for a new one.");
  new PublicKey(account); // throws on a bad address

  const q = mint === "auto" ? await autoPick(inv, account) : await quoteInvoice(inv, mint);
  if (q.verdict.level === "block") throw new PayError(`${q.symbol} can't be used: ${q.verdict.reasons[0]}`);

  let transaction: string;
  if (q.mint === USDC_MINT) {
    transaction = await buildUsdcTransfer(account, inv.settleTo, BigInt(inv.usdcUnits), inv.id);
  } else {
    const ix = await swapInstructions(q.quote!, account, usdcAccountOf(inv.settleTo).toBase58());
    transaction = await buildSwapTransfer(account, inv.settleTo, inv.id, ix);
  }
  await store.updateInvoice(inv.id, { attempt: { account, mint: q.mint, symbol: q.symbol, inAmount: q.amountIn, at: Date.now() } });
  const sym = CURRENCIES[inv.currency].symbol;
  return {
    transaction,
    message: `Pay ${sym}${inv.fiat.toLocaleString()} to ${inv.merchantName} with ~${fmt(q.amountIn)} ${q.symbol}`,
    quote: q,
  };
}

const fmt = (n: number) => (n >= 1000 ? Math.round(n).toLocaleString() : n.toLocaleString("en-US", { maximumSignificantDigits: 5 }));

/* ----------------------------------------------------- payment detection */

const g = globalThis as unknown as { __seenSigs?: Set<string> };
const seen = (g.__seenSigs ??= new Set());

/**
 * Looks at recent transactions into the merchant's USDC account for one
 * carrying this invoice's memo and at least the invoice amount.
 */
export async function detectPayment(inv: Invoice): Promise<Invoice> {
  if (inv.status === "paid" || inv.status === "cancelled") return inv;
  if (inv.bank) {
    inv = await detectBankPayment(inv);
    if (inv.status === "paid") return inv;
  }
  const ata = usdcAccountOf(inv.settleTo);
  const sigs = await connection.getSignaturesForAddress(ata, { limit: 25 }, "confirmed").catch(() => []);
  const memo = memoText(inv.id);
  for (const s of sigs) {
    if (s.err || (s.blockTime && s.blockTime * 1000 < inv.createdAt - 120_000)) continue;
    if (s.memo && !s.memo.includes(memo)) {
      seen.add(`${inv.id}:${s.signature}`);
      continue;
    }
    const key = `${inv.id}:${s.signature}`;
    if (seen.has(key)) continue;
    const tx = await connection.getParsedTransaction(s.signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (!tx?.meta) continue; // not visible yet, try next round
    seen.add(key);
    const logs = tx.meta.logMessages ?? [];
    if (!logs.some((l) => l.includes(memo))) continue;

    const bal = (list: typeof tx.meta.preTokenBalances, owner: string, mint: string) =>
      BigInt(list?.find((b) => b.owner === owner && b.mint === mint)?.uiTokenAmount.amount ?? "0");
    const received = bal(tx.meta.postTokenBalances, inv.settleTo, USDC_MINT) - bal(tx.meta.preTokenBalances, inv.settleTo, USDC_MINT);
    if (received < BigInt(inv.usdcUnits)) continue;

    // What did the payer spend? The fee payer's biggest token outflow (or SOL).
    const payer = tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey.toBase58() ?? null;
    let mint: string | null = null;
    let amountIn: number | null = null;
    if (payer) {
      for (const pre of tx.meta.preTokenBalances ?? []) {
        if (pre.owner !== payer) continue;
        const post = tx.meta.postTokenBalances?.find((p) => p.accountIndex === pre.accountIndex);
        const spent = (Number(pre.uiTokenAmount.amount) - Number(post?.uiTokenAmount.amount ?? 0)) / 10 ** pre.uiTokenAmount.decimals;
        if (spent > 0 && (amountIn === null || spent > amountIn)) {
          mint = pre.mint;
          amountIn = spent;
        }
      }
      if (!mint) {
        const idx = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey.toBase58() === payer);
        const lamports = (tx.meta.preBalances[idx] ?? 0) - (tx.meta.postBalances[idx] ?? 0) - tx.meta.fee;
        if (lamports > 0) {
          mint = WSOL_MINT;
          amountIn = lamports / 1e9;
        }
      }
    }
    const symbol = mint ? (inv.attempt?.mint === mint ? inv.attempt.symbol : symbolOf(mint, await tokenMarket(mint).catch(() => null))) : null;
    return (
      await store.updateInvoice(inv.id, {
        status: "paid",
        paid: { method: "token", signature: s.signature, payer, mint, symbol, amountIn, usdcReceived: Number(received) / 1e6, at: (s.blockTime ?? Date.now() / 1000) * 1000 },
      }) ?? inv
    );
  }
  return refreshExpiry(inv);
}

export const explorerTx = (sig: string) => `https://solscan.io/tx/${sig}`;
export type { Currency };

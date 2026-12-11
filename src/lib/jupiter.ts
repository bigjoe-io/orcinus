import "server-only";
import { config } from "./config";
import { USDC_MINT } from "./tokens";

/** Jupiter Swap API: routes any token into the merchant's exact USDC amount. */

export type JupQuote = {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: "ExactIn" | "ExactOut";
  slippageBps: number;
  priceImpactPct: string;
  routePlan: { swapInfo: { label: string; inputMint: string; outputMint: string } }[];
  [k: string]: unknown;
};

export class JupiterError extends Error {}

async function jup<T>(path: string, init?: { body?: unknown }): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (config.JUPITER_API_KEY) headers["x-api-key"] = config.JUPITER_API_KEY;
  if (init?.body) headers["content-type"] = "application/json";
  const r = await fetch(`${config.JUPITER_API_URL}${path}`, {
    method: init?.body ? "POST" : "GET",
    headers,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string; errorCode?: string };
  if (!r.ok || (j as { error?: string }).error) {
    throw new JupiterError((j as { error?: string }).error ?? `Jupiter ${r.status}`);
  }
  return j;
}

/**
 * Quote: how much of `inputMint` buys exactly `usdcUnits` USDC.
 * Tries ExactOut first (merchant gets exactly the invoice); if no ExactOut route
 * exists, falls back to an ExactIn quote sized from `estimatedIn`, whose
 * worst-case output still covers the invoice.
 */
export async function quoteForUsdc(inputMint: string, usdcUnits: bigint, estimatedInUnits?: bigint): Promise<JupQuote> {
  const common = `inputMint=${inputMint}&outputMint=${USDC_MINT}&slippageBps=${config.SLIPPAGE_BPS}&restrictIntermediateTokens=true`;
  try {
    return await jup<JupQuote>(`/quote?${common}&amount=${usdcUnits}&swapMode=ExactOut`);
  } catch (e) {
    if (!estimatedInUnits) throw e;
  }
  // ExactIn fallback: pad the input so the minimum output (after slippage) still covers the invoice.
  let amount = (estimatedInUnits! * BigInt(10_000 + config.SLIPPAGE_BPS + 150)) / 10_000n;
  for (let i = 0; i < 3; i++) {
    const q = await jup<JupQuote>(`/quote?${common}&amount=${amount}&swapMode=ExactIn`);
    const min = BigInt(q.otherAmountThreshold);
    if (min >= usdcUnits) return q;
    amount = (amount * usdcUnits * 102n) / (min * 100n) + 1n;
  }
  throw new JupiterError("No route covers this amount");
}

/** Max input the customer can be charged for this quote. */
export const maxInUnits = (q: JupQuote) => BigInt(q.swapMode === "ExactOut" ? q.otherAmountThreshold : q.inAmount);

export type JupInstruction = {
  programId: string;
  accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
  data: string; // base64
};

export type JupSwapInstructions = {
  computeBudgetInstructions: JupInstruction[];
  setupInstructions: JupInstruction[];
  swapInstruction: JupInstruction;
  cleanupInstruction: JupInstruction | null;
  otherInstructions: JupInstruction[];
  addressLookupTableAddresses: string[];
};

/** The swap as instructions, so Orcinus can add the merchant's token account and a memo around it. */
export function swapInstructions(quote: JupQuote, userPublicKey: string, destinationTokenAccount: string) {
  return jup<JupSwapInstructions>("/swap-instructions", {
    body: {
      quoteResponse: quote,
      userPublicKey,
      destinationTokenAccount,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: "high" } },
    },
  });
}

export const routeLabels = (q: JupQuote) => [...new Set(q.routePlan.map((r) => r.swapInfo.label))];

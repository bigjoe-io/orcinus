import { ApiError, handle, json, preflight } from "@/lib/api";
import { quoteInvoice } from "@/lib/payments";
import { store } from "@/lib/store";
import { isBase58Address, POPULAR_TOKENS } from "@/lib/tokens";

/**
 * What a customer would pay for this checkout with a given token, and whether
 * it passes the liquidity check. Public (no key), so it can be called from a browser.
 * ?token=<mint or symbol>
 */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/v1/checkouts/[id]/quote">) => {
  const inv = await store.invoice((await ctx.params).id);
  if (!inv) throw new ApiError(404, "not_found", "No such checkout");
  const t = new URL(req.url).searchParams.get("token")?.trim() ?? "";
  const mint = isBase58Address(t) ? t : POPULAR_TOKENS.find((p) => p.symbol.toLowerCase() === t.toLowerCase())?.mint;
  if (!mint) throw new ApiError(400, "invalid_request", "token: pass a mint address or one of " + POPULAR_TOKENS.map((p) => p.symbol).join(", "));
  const q = await quoteInvoice(inv, mint);
  return json({
    object: "quote",
    checkout: inv.id,
    token: { mint: q.mint, symbol: q.symbol, name: q.name, price_usd: q.priceUsd },
    amount: q.amountIn,
    max_amount: q.maxAmountIn,
    usdc_amount: inv.usdc,
    price_impact_pct: q.priceImpactPct,
    liquidity_usd: q.liquidityUsd,
    volume_24h_usd: q.volume24hUsd,
    route: q.route,
    accepted: q.verdict.level !== "block",
    verdict: q.verdict,
  });
});

export const OPTIONS = preflight;

import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { buildPayment, PayError } from "@/lib/payments";
import { isSolanaAddress } from "@/lib/solana";
import { store } from "@/lib/store";
import { isBase58Address } from "@/lib/tokens";

/**
 * Solana Pay transaction request (https://docs.solanapay.com/spec#specification-transaction-request).
 * GET  → label and icon the wallet shows.
 * POST → { account } in, a signed-by-nobody transaction out: swap the chosen
 *        token (or, with no ?token, the best one the wallet holds) into the
 *        merchant's exact USDC amount.
 */
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Accept-Encoding",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: cors });
}

export async function GET(_req: Request, ctx: RouteContext<"/api/pay/[id]">) {
  const { id } = await ctx.params;
  const inv = await store.invoice(id);
  return NextResponse.json(
    { label: inv ? `${inv.merchantName} · Orcinus` : "Orcinus", icon: `${config.PUBLIC_URL}/logo.png` },
    { headers: cors },
  );
}

export async function POST(req: Request, ctx: RouteContext<"/api/pay/[id]">) {
  const { id } = await ctx.params;
  const inv = await store.invoice(id);
  if (!inv) return NextResponse.json({ message: "Invoice not found" }, { status: 404, headers: cors });

  const body = (await req.json().catch(() => ({}))) as { account?: string };
  if (!body.account || !isSolanaAddress(body.account))
    return NextResponse.json({ message: "Missing or invalid account" }, { status: 400, headers: cors });

  const token = new URL(req.url).searchParams.get("token");
  if (token && !isBase58Address(token)) return NextResponse.json({ message: "Invalid token" }, { status: 400, headers: cors });

  try {
    const r = await buildPayment(inv, body.account, token ?? "auto");
    return NextResponse.json(
      {
        transaction: r.transaction,
        message: r.message,
        quote: {
          symbol: r.quote.symbol,
          amountIn: r.quote.amountIn,
          maxAmountIn: r.quote.maxAmountIn,
          priceImpactPct: r.quote.priceImpactPct,
          route: r.quote.route,
        },
      },
      { headers: cors },
    );
  } catch (e) {
    const message = e instanceof PayError ? e.message : `Couldn't build the payment: ${(e as Error).message}`;
    if (!(e instanceof PayError)) console.error("[pay]", e);
    return NextResponse.json({ message }, { status: 400, headers: cors });
  }
}

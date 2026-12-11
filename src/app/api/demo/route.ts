import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { isCurrency } from "@/lib/currencies";
import { createInvoice } from "@/lib/payments";
import { store } from "@/lib/store";

/**
 * POST /api/demo { amount?, currency? } → a real checkout for the demo merchant,
 * so anyone can try paying with any token without setting up the bot.
 */
const g = globalThis as unknown as { __demoHits?: Map<string, number[]> };
const hits = (g.__demoHits ??= new Map<string, number[]>());

export async function POST(req: Request) {
  if (!config.DEMO_MERCHANT_ADDRESS) return NextResponse.json({ error: "Demo is off" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const recent = (hits.get(ip) ?? []).filter((t) => Date.now() - t < 60_000);
  if (recent.length >= 5) return NextResponse.json({ error: "Too many demo checkouts, try again in a minute" }, { status: 429 });
  hits.set(ip, [...recent, Date.now()]);

  const body = (await req.json().catch(() => ({}))) as { amount?: number; currency?: string };
  const currency = body.currency && isCurrency(body.currency) ? body.currency : isCurrency(config.DEMO_CURRENCY) ? config.DEMO_CURRENCY : "NGN";
  const defaults = { NGN: 500, EUR: 0.5, GBP: 0.5, CAD: 1, AUD: 1, MYR: 2, PHP: 30 } as const;
  const amount = Math.min(Number(body.amount) || defaults[currency], currency === "NGN" ? 20_000 : 20);

  const existing = await store.merchant("demo");
  const merchant =
    existing?.currency === currency && existing.settle?.address === config.DEMO_MERCHANT_ADDRESS
      ? existing
      : await store.saveMerchant({
          id: "demo",
          chatId: null,
          name: "Orcinus Demo Café",
          currency,
          settle: { type: "wallet", address: config.DEMO_MERCHANT_ADDRESS },
          createdAt: Date.now(),
        });
  try {
    const inv = await createInvoice(merchant, amount, "Jollof rice and chicken");
    return NextResponse.json({ id: inv.id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

import { handle, json, preflight } from "@/lib/api";
import { fiatPerUsdc } from "@/lib/coingecko";
import { pajEnabled } from "@/lib/config";
import { paj } from "@/lib/paj";

/** Live rates: currency per 1 USDC (CoinGecko), plus the naira bank rates. Public. */
export const GET = handle(async () => {
  const [fx, sell, buy] = await Promise.all([
    fiatPerUsdc(),
    pajEnabled() ? paj.sellRate("NGN").catch(() => null) : null,
    pajEnabled() ? paj.buyRate("NGN").catch(() => null) : null,
  ]);
  return json({
    object: "rates",
    base: "USDC",
    rates: fx,
    source: "coingecko",
    ngn_bank: { bank_transfer_in: buy, bank_payout: sell, source: "paj" },
    updated_at: new Date().toISOString(),
  });
});

export const OPTIONS = preflight;

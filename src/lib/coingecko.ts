import "server-only";
import { config } from "./config";
import { CURRENCY_CODES, type Currency } from "./currencies";

/**
 * CoinGecko API: the data behind every price Orcinus shows.
 *  - /simple/price                      USDC in each merchant currency (fiat rates)
 *  - /onchain/simple/.../token_price    onchain USD price + total pool liquidity per token
 *  - /onchain/networks/solana/tokens    token name, symbol, logo, liquidity, volume
 *  - /onchain/.../tokens/{mint}/pools   the pools behind that liquidity
 *  - /onchain/search/pools              find a token by ticker
 */
const BASE = config.COINGECKO_PLAN === "demo" ? "https://api.coingecko.com/api/v3" : "https://pro-api.coingecko.com/api/v3";
const FREE = "https://api.coingecko.com/api/v3";

export class CoinGeckoError extends Error {}

async function cg<T>(path: string, { needsKey = true } = {}): Promise<T> {
  const key = config.COINGECKO_API_KEY;
  const base = key ? BASE : FREE;
  if (!key && needsKey) throw new CoinGeckoError("CoinGecko API key missing (COINGECKO_API_KEY)");
  const headers: Record<string, string> = { accept: "application/json" };
  if (key) headers[config.COINGECKO_PLAN === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key"] = key;
  const r = await fetch(`${base}${path}`, { headers, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!r.ok) {
    const body = await r.text().catch(() => "");
    throw new CoinGeckoError(`CoinGecko ${r.status} on ${path.split("?")[0]}: ${body.slice(0, 160)}`);
  }
  return (await r.json()) as T;
}

/* ------------------------------------------------------------------ cache */

type Entry = { at: number; v: unknown; p?: Promise<unknown> };
const g = globalThis as unknown as { __cgCache?: Map<string, Entry> };
const cache = (g.__cgCache ??= new Map());

async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return (hit.p ?? hit.v) as Promise<T> | T;
  const p = fn();
  cache.set(key, { at: Date.now(), v: hit?.v, p });
  try {
    const v = await p;
    cache.set(key, { at: Date.now(), v });
    return v;
  } catch (e) {
    if (hit?.v !== undefined) {
      cache.set(key, { at: hit.at, v: hit.v }); // keep serving the last good value
      return hit.v as T;
    }
    cache.delete(key);
    throw e;
  }
}

/* ------------------------------------------------------------ fiat rates */

/** How many units of each merchant currency one USDC is worth. */
export function fiatPerUsdc(): Promise<Record<Currency, number>> {
  return cached("fiat", 60_000, async () => {
    const vs = CURRENCY_CODES.map((c) => c.toLowerCase()).join(",");
    const j = await cg<{ "usd-coin": Record<string, number> }>(
      `/simple/price?ids=usd-coin&vs_currencies=${vs}&include_last_updated_at=true`,
      { needsKey: false },
    );
    const out = {} as Record<Currency, number>;
    for (const c of CURRENCY_CODES) {
      const v = j["usd-coin"]?.[c.toLowerCase()];
      if (!v) throw new CoinGeckoError(`No ${c} rate from CoinGecko`);
      out[c] = v;
    }
    return out;
  });
}

/* ---------------------------------------------------------- onchain data */

export type TokenMarket = {
  mint: string;
  name: string;
  symbol: string;
  decimals: number | null;
  image: string | null;
  priceUsd: number | null;
  liquidityUsd: number; // total_reserve_in_usd across the token's pools
  volume24hUsd: number;
  marketCapUsd: number | null;
};

type TokenAttrs = {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  image_url: string | null;
  price_usd: string | null;
  total_reserve_in_usd: string | null;
  volume_usd?: { h24?: string | null };
  market_cap_usd: string | null;
  fdv_usd: string | null;
};

const toMarket = (a: TokenAttrs): TokenMarket => ({
  mint: a.address,
  name: a.name,
  symbol: a.symbol,
  decimals: a.decimals ?? null,
  image: a.image_url && !a.image_url.includes("missing") ? a.image_url : null,
  priceUsd: a.price_usd ? Number(a.price_usd) : null,
  liquidityUsd: Number(a.total_reserve_in_usd ?? 0),
  volume24hUsd: Number(a.volume_usd?.h24 ?? 0),
  marketCapUsd: a.market_cap_usd ? Number(a.market_cap_usd) : a.fdv_usd ? Number(a.fdv_usd) : null,
});

/** Market data for one Solana token. null when CoinGecko doesn't track it. */
export function tokenMarket(mint: string): Promise<TokenMarket | null> {
  return cached(`tok:${mint}`, 30_000, async () => {
    try {
      const j = await cg<{ data: { attributes: TokenAttrs } }>(`/onchain/networks/solana/tokens/${mint}`);
      return toMarket(j.data.attributes);
    } catch (e) {
      if (e instanceof CoinGeckoError && /\b404\b/.test(e.message)) return null;
      throw e;
    }
  });
}

/** Market data for many tokens at once (30 per request). */
export async function tokenMarkets(mints: string[]): Promise<Map<string, TokenMarket>> {
  const out = new Map<string, TokenMarket>();
  const todo: string[] = [];
  for (const m of mints) {
    const hit = cache.get(`tok:${m}`);
    if (hit && hit.v && Date.now() - hit.at < 30_000) out.set(m, hit.v as TokenMarket);
    else todo.push(m);
  }
  for (let i = 0; i < todo.length; i += 30) {
    const chunk = todo.slice(i, i + 30);
    const j = await cg<{ data: { attributes: TokenAttrs }[] }>(`/onchain/networks/solana/tokens/multi/${chunk.join(",")}`);
    for (const d of j.data ?? []) {
      const t = toMarket(d.attributes);
      cache.set(`tok:${t.mint}`, { at: Date.now(), v: t });
      out.set(t.mint, t);
    }
  }
  return out;
}

export type Pool = {
  address: string;
  name: string;
  dex: string;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  createdAt: string | null;
};

/** The token's biggest pools (where a swap would actually happen). */
export function tokenPools(mint: string): Promise<Pool[]> {
  return cached(`pools:${mint}`, 60_000, async () => {
    const j = await cg<{
      data: {
        attributes: {
          address: string;
          name: string;
          reserve_in_usd: string;
          volume_usd: { h24: string };
          price_change_percentage?: { h24?: string };
          pool_created_at: string | null;
        };
        relationships?: { dex?: { data?: { id: string } } };
      }[];
    }>(`/onchain/networks/solana/tokens/${mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc`);
    return (j.data ?? []).slice(0, 5).map((p) => ({
      address: p.attributes.address,
      name: p.attributes.name,
      dex: prettyDex(p.relationships?.dex?.data?.id ?? ""),
      liquidityUsd: Number(p.attributes.reserve_in_usd ?? 0),
      volume24hUsd: Number(p.attributes.volume_usd?.h24 ?? 0),
      priceChange24hPct: p.attributes.price_change_percentage?.h24 ? Number(p.attributes.price_change_percentage.h24) : null,
      createdAt: p.attributes.pool_created_at,
    }));
  });
}

const prettyDex = (id: string) =>
  id
    .replace(/[-_]solana$/, "")
    .split(/[-_]/)
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");

/** Find a Solana token by ticker or name: the base token of the most liquid matching pool. */
export function searchToken(query: string): Promise<{ mint: string; symbol: string; name: string }[]> {
  return cached(`search:${query.toLowerCase()}`, 5 * 60_000, async () => {
    const j = await cg<{
      data: { attributes: { name: string; reserve_in_usd: string }; relationships: { base_token: { data: { id: string } } } }[];
      included?: { id: string; attributes: { address: string; symbol: string; name: string } }[];
    }>(`/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token`);
    const tokens = new Map((j.included ?? []).map((t) => [t.id, t.attributes]));
    const seen = new Set<string>();
    const out: { mint: string; symbol: string; name: string }[] = [];
    const sorted = [...(j.data ?? [])].sort((a, b) => Number(b.attributes.reserve_in_usd) - Number(a.attributes.reserve_in_usd));
    for (const p of sorted) {
      const t = tokens.get(p.relationships.base_token.data.id);
      if (!t || seen.has(t.address)) continue;
      seen.add(t.address);
      out.push({ mint: t.address, symbol: t.symbol, name: t.name });
    }
    return out.slice(0, 5);
  });
}

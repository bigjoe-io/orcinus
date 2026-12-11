import "server-only";

/**
 * All settings come from the environment (.env.local in development).
 * Nothing secret has a default.
 */
const env = (k: string, d = "") => process.env[k]?.trim() || d;
const num = (k: string, d: number) => {
  const v = Number(process.env[k]);
  return Number.isFinite(v) && process.env[k] !== "" && process.env[k] !== undefined ? v : d;
};

export const config = {
  /** Public https URL of this app (used in Solana Pay links, QR codes and Telegram buttons). */
  PUBLIC_URL: env("PUBLIC_URL", "http://localhost:3000").replace(/\/$/, ""),

  SOLANA_RPC_URL: env("SOLANA_RPC_URL", "https://api.mainnet-beta.solana.com"),

  /** CoinGecko: the hackathon Analyst key is a "pro" key. A free Demo key works with COINGECKO_PLAN=demo. */
  COINGECKO_API_KEY: env("COINGECKO_API_KEY"),
  COINGECKO_PLAN: env("COINGECKO_PLAN", "pro") as "pro" | "demo",

  /** Jupiter Swap API. lite-api is free; api.jup.ag needs JUPITER_API_KEY. */
  JUPITER_API_URL: env("JUPITER_API_URL", "https://lite-api.jup.ag/swap/v1").replace(/\/$/, ""),
  JUPITER_API_KEY: env("JUPITER_API_KEY"),

  TELEGRAM_BOT_TOKEN: env("TELEGRAM_BOT_TOKEN"),
  /** Bot username without @, for the "Open in Telegram" links on the website. */
  TELEGRAM_BOT_USERNAME: env("TELEGRAM_BOT_USERNAME").replace(/^@/, ""),
  /** "polling" (default, one long-running server) or "webhook" (Telegram calls /api/telegram). */
  TELEGRAM_MODE: env("TELEGRAM_MODE", "polling") as "polling" | "webhook",
  TELEGRAM_WEBHOOK_SECRET: env("TELEGRAM_WEBHOOK_SECRET"),

  /** PAJ Cash public API v2 (docs.paj.cash): USDC on Solana → Nigerian bank. */
  PAJ_API_KEY: env("PAJ_API_KEY"),
  PAJ_API_URL: env("PAJ_API_URL", "https://api.paj.cash").replace(/\/$/, ""),

  /** Where the JSON store lives. Mount a persistent disk here in production. */
  DATA_DIR: env("DATA_DIR", "./data"),

  /** Wallet that receives the landing page's demo checkouts. Unset = demo button hidden. */
  DEMO_MERCHANT_ADDRESS: env("DEMO_MERCHANT_ADDRESS"),
  DEMO_CURRENCY: env("DEMO_CURRENCY", "NGN"),

  INVOICE_TTL_MIN: num("INVOICE_TTL_MIN", 30),
  /** Refuse a token if swapping it to USDC would move its price more than this. */
  MAX_PRICE_IMPACT_PCT: num("MAX_PRICE_IMPACT_PCT", 3),
  /** Refuse a token whose pools hold less than this (USD), per CoinGecko. */
  MIN_LIQUIDITY_USD: num("MIN_LIQUIDITY_USD", 5000),
  /** A payment may use at most 1/N of a token's total liquidity. */
  LIQUIDITY_MULTIPLE: num("LIQUIDITY_MULTIPLE", 50),
  SLIPPAGE_BPS: num("SLIPPAGE_BPS", 100),
};

export const telegramEnabled = () => Boolean(config.TELEGRAM_BOT_TOKEN);
export const pajEnabled = () => Boolean(config.PAJ_API_KEY);

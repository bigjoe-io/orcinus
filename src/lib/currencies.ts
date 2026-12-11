/** Currencies a merchant can price in. Settlement is always USDC on Solana. */
export const CURRENCIES = {
  NGN: { name: "Nigerian naira", symbol: "₦", flag: "🇳🇬", decimals: 0 },
  EUR: { name: "Euro", symbol: "€", flag: "🇪🇺", decimals: 2 },
  GBP: { name: "British pound", symbol: "£", flag: "🇬🇧", decimals: 2 },
  CAD: { name: "Canadian dollar", symbol: "C$", flag: "🇨🇦", decimals: 2 },
  AUD: { name: "Australian dollar", symbol: "A$", flag: "🇦🇺", decimals: 2 },
  MYR: { name: "Malaysian ringgit", symbol: "RM", flag: "🇲🇾", decimals: 2 },
  PHP: { name: "Philippine peso", symbol: "₱", flag: "🇵🇭", decimals: 2 },
} as const;

export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[];
export const isCurrency = (c: string): c is Currency => c in CURRENCIES;

export function formatFiat(amount: number, currency: Currency) {
  const c = CURRENCIES[currency];
  return `${c.symbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: c.decimals,
    maximumFractionDigits: c.decimals,
  })}`;
}

export function formatToken(amount: number) {
  if (amount === 0) return "0";
  if (amount >= 1000) return amount.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (amount >= 1) return amount.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return amount.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

export const formatUsd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function formatCompactUsd(n: number) {
  return `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;
}

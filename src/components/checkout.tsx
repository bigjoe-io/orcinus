"use client";

import { VersionedTransaction } from "@solana/web3.js";
import { AlertTriangle, Building2, CheckCircle2, Coins, Copy, ExternalLink, Loader2, ShieldCheck, ShieldX, Smartphone, Wallet } from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { CURRENCIES, formatCompactUsd, formatFiat, formatToken, type Currency } from "@/lib/currencies";
import { isBase58Address, POPULAR_TOKENS } from "@/lib/tokens";
import { cn } from "@/lib/utils";

type Invoice = {
  id: string;
  merchantName: string;
  fiat: number;
  currency: Currency;
  note: string | null;
  usdc: number;
  rate: number;
  rateSource: "coingecko" | "paj";
  settleType: "wallet" | "bank";
  status: "pending" | "paid" | "expired" | "cancelled";
  expiresAt: number;
  paid: { method?: "token" | "bank"; signature: string; symbol: string | null; amountIn: number | null; usdcReceived: number; at: number } | null;
  bankTransfer: boolean;
  redirectUrl: string | null;
  bank: { accountNumber: string; accountName: string; bankName: string; fiat: number; usdc: number; status: string } | null;
};

type Quote = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  amountIn: number;
  maxAmountIn: number;
  priceImpactPct: number;
  route: string[];
  verdict: { level: "ok" | "warn" | "block"; reasons: string[] };
};

type Holding = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  amount: number;
  valueUsd: number | null;
  liquidityUsd: number | null;
  enough: boolean;
};

type Provider = {
  publicKey?: { toBase58(): string } | null;
  connect(): Promise<{ publicKey: { toBase58(): string } }>;
  signAndSendTransaction(tx: VersionedTransaction): Promise<{ signature: string } | string>;
};

function getProvider(): Provider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    phantom?: { solana?: Provider };
    solflare?: Provider & { isSolflare?: boolean };
    backpack?: Provider;
    solana?: Provider;
  };
  return w.phantom?.solana ?? w.solflare ?? w.backpack ?? w.solana ?? null;
}

const AUTO = "auto";
const noopSubscribe = () => () => {};

export function Checkout({ initial, baseUrl }: { initial: Invoice; baseUrl: string }) {
  const [inv, setInv] = useState(initial);
  const [mint, setMint] = useState<string>(AUTO);
  const [custom, setCustom] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[] | null>(null);
  const [paying, setPaying] = useState<"idle" | "building" | "signing" | "sent">("idle");
  const [payErr, setPayErr] = useState<string | null>(null);
  const hasProvider = useSyncExternalStore(noopSubscribe, () => Boolean(getProvider()), () => false);
  const [now, setNow] = useState(() => Date.now());
  const [method, setMethod] = useState<"token" | "bank">(initial.bank ? "bank" : "token");

  const pending = inv.status === "pending";
  const payUrl = useMemo(
    () => `solana:${encodeURIComponent(`${baseUrl}/api/pay/${inv.id}${mint !== AUTO ? `?token=${mint}` : ""}`)}`,
    [baseUrl, inv.id, mint],
  );

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Poll the invoice until it's settled.
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/invoices/${inv.id}`, { cache: "no-store" }).catch(() => null);
      if (r?.ok) setInv(await r.json());
    }, 3000);
    return () => clearInterval(t);
  }, [inv.id, pending]);

  useEffect(() => {
    QRCode.toDataURL(payUrl, { width: 560, margin: 1, errorCorrectionLevel: "M" }).then(setQr);
  }, [payUrl]);

  // Live quote for the chosen token (refreshed every 20 s).
  useEffect(() => {
    if (mint === AUTO || !pending) return;
    let stale = false;
    const load = () =>
      fetch(`/api/quote?invoice=${inv.id}&token=${mint}`, { cache: "no-store" })
        .then(async (r) => {
          const j = await r.json();
          if (stale) return;
          if (!r.ok) throw new Error(j.error ?? "Quote failed");
          setQuote(j);
          setQuoteErr(null);
        })
        .catch((e) => !stale && setQuoteErr(e.message))
        .finally(() => !stale && setQuoting(false));
    load();
    const t = setInterval(load, 20_000);
    return () => {
      stale = true;
      clearInterval(t);
    };
  }, [mint, inv.id, pending]);

  const connect = useCallback(async () => {
    const p = getProvider();
    if (!p) return;
    try {
      const r = await p.connect();
      const a = r.publicKey.toBase58();
      setAccount(a);
      const h = await fetch(`/api/holdings?invoice=${inv.id}&owner=${a}`).then((x) => x.json());
      if (Array.isArray(h)) setHoldings(h);
    } catch (e) {
      setPayErr((e as Error).message);
    }
  }, [inv.id]);

  const pay = useCallback(async () => {
    const p = getProvider();
    if (!p || !account) return;
    setPayErr(null);
    setPaying("building");
    try {
      const r = await fetch(`/api/pay/${inv.id}${mint !== AUTO ? `?token=${mint}` : ""}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? "Couldn't build the payment");
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(j.transaction), (c) => c.charCodeAt(0)));
      setPaying("signing");
      await p.signAndSendTransaction(tx);
      setPaying("sent");
    } catch (e) {
      setPaying("idle");
      setPayErr((e as Error).message);
    }
  }, [account, inv.id, mint]);

  const choose = (m: string) => {
    if (m === mint) return;
    setMint(m);
    setPayErr(null);
    setQuoteErr(null);
    setQuoting(m !== AUTO);
  };

  const cur = CURRENCIES[inv.currency];
  const left = Math.max(0, inv.expiresAt - now);
  const mm = String(Math.floor(left / 60_000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  const shown = quote?.mint === mint ? quote : null;
  const blocked = shown?.verdict.level === "block";
  const selectedLabel = mint === AUTO ? "any token" : (shown?.symbol ?? POPULAR_TOKENS.find((t) => t.mint === mint)?.symbol ?? "token");

  return (
    <main className="app-bg flex min-h-screen flex-col">
      <header className="container-page flex h-16 items-center justify-between">
        <Link href="/" className="focus-ring rounded-lg">
          <Logo />
        </Link>
        <span className="text-xs text-muted-foreground">Secure checkout on Solana</span>
      </header>

      <div className="container-page grid flex-1 items-start gap-6 pb-12 lg:grid-cols-[minmax(0,1fr)_420px]">
        {/* ------------------------------------------------ amount + token */}
        <section className="glass rounded-lg p-6 md:p-8">
          <p className="text-sm text-muted-foreground">Pay {inv.merchantName}</p>
          <p className="mt-1 font-mono text-5xl font-semibold tracking-tight tabular-nums md:text-6xl">{formatFiat(inv.fiat, inv.currency)}</p>
          {inv.note && <p className="mt-2 text-base">{inv.note}</p>}
          <p className="mt-3 text-sm text-muted-foreground">
            = <span className="font-mono tabular-nums text-foreground">{inv.usdc.toFixed(2)} USDC</span> · 1 USDC ={" "}
            <span className="font-mono tabular-nums">{formatFiat(inv.rate, inv.currency)}</span> ({inv.rateSource === "paj" ? "bank payout rate" : "CoinGecko"})
          </p>

          {inv.status === "paid" && inv.paid ? (
            <Paid inv={inv} />
          ) : inv.status !== "pending" ? (
            <div className="mt-8 rounded-lg bg-warning-soft p-6 text-warning">
              <p className="text-lg font-semibold">{inv.status === "expired" ? "This payment request has expired" : "This payment request was cancelled"}</p>
              <p className="mt-1 text-sm">Ask {inv.merchantName} for a new one.</p>
            </div>
          ) : (
            <>
              {inv.bankTransfer && (
                <div className="mt-8 grid grid-cols-2 gap-1 rounded-md bg-card p-1" role="tablist" aria-label="Payment method">
                  <MethodTab active={method === "token"} onClick={() => setMethod("token")} icon={<Coins className="size-4" />}>
                    Any token
                  </MethodTab>
                  <MethodTab active={method === "bank"} onClick={() => setMethod("bank")} icon={<Building2 className="size-4" />}>
                    Bank transfer
                  </MethodTab>
                </div>
              )}
              {method === "bank" ? (
                <BankPanel inv={inv} onInvoice={setInv} />
              ) : (
              <>
              <h2 className="mt-8 text-sm font-medium">Pay with</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <Chip active={mint === AUTO} onClick={() => choose(AUTO)}>
                  Best token in my wallet
                </Chip>
                {POPULAR_TOKENS.map((t) => (
                  <Chip key={t.mint} active={mint === t.mint} onClick={() => choose(t.mint)}>
                    {t.symbol}
                  </Chip>
                ))}
              </div>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isBase58Address(custom.trim())) choose(custom.trim());
                }}
              >
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder="Or paste any Solana token address"
                  className="focus-ring min-h-11 flex-1 rounded-md border border-border bg-panel px-4 font-mono text-sm"
                  aria-label="Token mint address"
                />
                <Button type="submit" variant="ghost" className="border border-border" disabled={!isBase58Address(custom.trim())}>
                  Use
                </Button>
              </form>

              {account && holdings && (
                <div className="mt-6">
                  <h3 className="text-sm font-medium">In your wallet</h3>
                  <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg bg-panel">
                    {holdings.length === 0 && <li className="p-4 text-sm text-muted-foreground">No tokens found.</li>}
                    {holdings.slice(0, 8).map((h) => (
                      <li key={h.mint}>
                        <button
                          type="button"
                          onClick={() => choose(h.mint)}
                          className={cn("focus-ring flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-card", mint === h.mint && "bg-accent-soft")}
                        >
                          <TokenIcon src={h.image} symbol={h.symbol} />
                          <span className="flex-1">
                            <span className="block text-sm font-medium">{h.symbol}</span>
                            <span className="block font-mono text-xs text-muted-foreground tabular-nums">
                              {formatToken(h.amount)} {h.valueUsd !== null ? `· $${h.valueUsd.toFixed(2)}` : ""}
                            </span>
                          </span>
                          <span className={cn("text-xs", h.enough ? "text-success" : "text-muted-foreground")}>{h.enough ? "Enough" : "Not enough"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <QuotePanel mint={mint} quote={shown} err={quoteErr} loading={quoting} />
              </>
              )}
            </>
          )}
        </section>

        {/* ------------------------------------------------------- pay */}
        <aside className="glass flex flex-col rounded-lg p-6 md:p-8 lg:sticky lg:top-6">
          {pending && method === "bank" ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Pay by bank transfer</h2>
                <span className="font-mono text-sm tabular-nums text-muted-foreground">{mm}:{ss}</span>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
                <li className="flex gap-3"><Step n={1} />Tap <span className="text-foreground">Get account number</span>. The first time, confirm your BVN or NIN with a WhatsApp code.</li>
                <li className="flex gap-3"><Step n={2} />Send exactly {formatFiat(inv.fiat, inv.currency)} from any Nigerian bank app: OPay, Moniepoint, Kuda, GTBank…</li>
                <li className="flex gap-3"><Step n={3} />This page turns green when it lands. {inv.merchantName} receives USDC{inv.settleType === "bank" ? ", paid out to their bank" : ""}.</li>
              </ol>
              <p className="mt-6 text-xs text-muted-foreground">Bank transfers are handled by PAJ Cash. The account number is for this payment only.</p>
            </>
          ) : pending ? (
            <>
              {!hasProvider && (
                <div className="mb-6 md:hidden">
                  <p className="text-sm font-medium">On your phone?</p>
                  <p className="mt-1 text-xs text-muted-foreground">Open this checkout in your wallet app, then tap Pay.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={walletBrowse("phantom", baseUrl, inv.id)} className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md bg-[#ab9ff2] px-4 text-sm font-semibold text-[#1c1c3a]">
                      Open in Phantom
                    </a>
                    <a href={walletBrowse("solflare", baseUrl, inv.id)} className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md bg-[#fc7227] px-4 text-sm font-semibold text-white">
                      Open in Solflare
                    </a>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Scan with your wallet to pay with {selectedLabel}</h2>
                <span className="font-mono text-sm tabular-nums text-muted-foreground" aria-label="Time left">
                  {mm}:{ss}
                </span>
              </div>
              <div className="mx-auto mt-4 flex size-64 shrink-0 items-center justify-center rounded-lg border border-border bg-white p-3 md:size-72">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {qr ? <img src={qr} alt="Solana Pay QR code" width={264} height={264} className={cn("block size-full object-contain", blocked && "opacity-20")} /> : <Loader2 className="size-6 animate-spin" />}
              </div>
              <p className="mt-3 text-center text-xs text-muted-foreground">Open Phantom, Solflare or Backpack and scan with the wallet&apos;s own scanner.</p>

              <a
                href={payUrl}
                className="focus-ring mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border px-6 text-[15px] font-medium hover:bg-card md:hidden"
              >
                <Smartphone className="size-4" /> Open in wallet app
              </a>

              {hasProvider && (
                <div className="mt-4">
                  {!account ? (
                    <Button className="w-full" onClick={connect}>
                      <Wallet className="size-4" /> Connect browser wallet
                    </Button>
                  ) : (
                    <Button className="w-full" onClick={pay} disabled={blocked || paying !== "idle"}>
                      {paying === "idle" && <>Pay {formatFiat(inv.fiat, inv.currency)} with {selectedLabel}</>}
                      {paying === "building" && (
                        <>
                          <Loader2 className="size-4 animate-spin" /> Preparing…
                        </>
                      )}
                      {paying === "signing" && (
                        <>
                          <Loader2 className="size-4 animate-spin" /> Approve in your wallet…
                        </>
                      )}
                      {paying === "sent" && (
                        <>
                          <Loader2 className="size-4 animate-spin" /> Confirming on Solana…
                        </>
                      )}
                    </Button>
                  )}
                  {account && <p className="mt-2 truncate text-center font-mono text-xs text-muted-foreground">{account}</p>}
                </div>
              )}
              {payErr && <p className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">{payErr}</p>}

              <ul className="mt-6 space-y-2 text-sm text-muted-foreground">
                <li className="flex gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                  Liquidity checked with CoinGecko before you sign. Illiquid tokens are refused.
                </li>
                <li className="flex gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                  One transaction: your token is swapped and {inv.merchantName} receives exactly {inv.usdc.toFixed(2)} USDC
                  {inv.settleType === "bank" ? ", paid out to their bank in naira" : ""}.
                </li>
              </ul>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <p className="text-sm text-muted-foreground">
                {cur.flag} {inv.currency} checkout by Orcinus
              </p>
            </div>
          )}
          <p className="pt-6 text-center text-xs text-muted-foreground">
            Prices and liquidity: <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko</a> · Swaps: Jupiter
          </p>
        </aside>
      </div>
    </main>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "focus-ring min-h-9 rounded-md border px-4 text-sm font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-panel hover:bg-card",
      )}
    >
      {children}
    </button>
  );
}

function TokenIcon({ src, symbol }: { src: string | null; symbol: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" className="size-8 rounded-full bg-card" />;
  return <span className="flex size-8 items-center justify-center rounded-full bg-card text-xs font-semibold">{symbol.slice(0, 3)}</span>;
}

function QuotePanel({ mint, quote, err, loading }: { mint: string; quote: Quote | null; err: string | null; loading: boolean }) {
  if (mint === AUTO)
    return (
      <div className="mt-6 rounded-lg bg-panel p-5 text-sm text-muted-foreground">
        Scan the code and your wallet will be offered the <span className="text-foreground">best token you hold</span>: USDC if you have enough, otherwise the most
        liquid token that covers the amount. You see the exact amount in your wallet before approving.
      </div>
    );
  if (loading && !quote)
    return (
      <div className="mt-6 flex min-h-[21.5rem] sm:min-h-64 items-center justify-center gap-2 rounded-lg bg-panel p-5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Getting a live quote…
      </div>
    );
  if (err) return <div className="mt-6 flex min-h-[21.5rem] sm:min-h-64 items-center rounded-lg bg-warning-soft p-5 text-sm text-warning">{err}</div>;
  if (!quote) return null;
  const v = quote.verdict;
  return (
    <div className="mt-6 min-h-[21.5rem] sm:min-h-64 rounded-lg bg-panel p-5">
      <div className="flex items-center gap-3">
        <TokenIcon src={quote.image} symbol={quote.symbol} />
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">You pay about</p>
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {formatToken(quote.amountIn)} {quote.symbol}
          </p>
        </div>
      </div>
      {quote.maxAmountIn > quote.amountIn && (
        <p className="mt-2 text-xs text-muted-foreground">
          At most {formatToken(quote.maxAmountIn)} {quote.symbol} if the price moves (1% slippage).
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label="Price" value={quote.priceUsd ? `$${quote.priceUsd < 0.01 ? quote.priceUsd.toPrecision(3) : quote.priceUsd.toFixed(4)}` : "–"} />
        <Stat label="Liquidity" value={quote.liquidityUsd !== null ? formatCompactUsd(quote.liquidityUsd) : "–"} />
        <Stat label="24h volume" value={quote.volume24hUsd !== null ? formatCompactUsd(quote.volume24hUsd) : "–"} />
        <Stat label="Price impact" value={`${quote.priceImpactPct.toFixed(2)}%`} />
      </dl>
      <div
        className={cn(
          "mt-4 flex gap-2 rounded-md p-3 text-sm",
          v.level === "ok" && "bg-success-soft text-success",
          v.level === "warn" && "bg-warning-soft text-warning",
          v.level === "block" && "bg-red-50 text-red-700",
        )}
      >
        {v.level === "ok" ? <ShieldCheck className="size-4 shrink-0" /> : v.level === "warn" ? <AlertTriangle className="size-4 shrink-0" /> : <ShieldX className="size-4 shrink-0" />}
        <span>
          <span className="font-medium">{v.level === "ok" ? "Liquidity check passed. " : v.level === "warn" ? "Accepted with a warning. " : "Can't pay with this token. "}</span>
          {v.reasons.join(" · ")}
        </span>
      </div>
      {quote.route.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Route: {quote.route.join(" → ")}</p>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono tabular-nums">{value}</dd>
    </div>
  );
}

function Paid({ inv }: { inv: Invoice }) {
  const p = inv.paid!;
  return (
    <div className="mt-8 rounded-lg bg-success-soft p-6">
      <CheckCircle2 className="size-10 text-success" />
      <p className="mt-3 text-2xl font-semibold">Paid</p>
      <p className="mt-1 text-sm">
        {p.method === "bank" ? (
          <>
            You paid <span className="font-mono tabular-nums">{formatFiat(p.amountIn ?? inv.fiat, "NGN")}</span> by bank transfer.{" "}
          </>
        ) : p.symbol && p.amountIn ? (
          <>
            You paid <span className="font-mono tabular-nums">{formatToken(p.amountIn)} {p.symbol}</span>.{" "}
          </>
        ) : null}
        {inv.merchantName} received <span className="font-mono tabular-nums">{p.usdcReceived.toFixed(2)} USDC</span>
        {inv.settleType === "bank" ? ", on its way to their bank in naira" : ""}.
      </p>
      {!p.signature.startsWith("paj:") && <a href={`https://solscan.io/tx/${p.signature}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline">
        View transaction <ExternalLink className="size-3.5" />
      </a>}
      {p.symbol && p.symbol !== "USDC" && p.method !== "bank" && <p className="mt-4 text-xs text-muted-foreground">Swapped to USDC in the same transaction.</p>}
      {inv.redirectUrl && (
        <a href={returnUrl(inv.redirectUrl, inv.id)} className="focus-ring mt-6 flex min-h-11 items-center justify-center rounded-md bg-ink px-6 text-[15px] font-medium text-white">
          Back to {inv.merchantName}
        </a>
      )}
    </div>
  );
}

/** The merchant's return URL, with the checkout id and status appended. */
function returnUrl(raw: string, id: string) {
  try {
    const u = new URL(raw);
    u.searchParams.set("checkout_id", id);
    u.searchParams.set("status", "paid");
    return u.toString();
  } catch {
    return raw;
  }
}

/** Universal links that open this checkout inside a wallet's built-in browser, where it can connect and pay. */
function walletBrowse(wallet: "phantom" | "solflare", baseUrl: string, id: string) {
  const page = encodeURIComponent(`${baseUrl}/pay/${id}`);
  const ref = encodeURIComponent(baseUrl);
  return wallet === "phantom" ? `https://phantom.app/ul/browse/${page}?ref=${ref}` : `https://solflare.com/ul/v1/browse/${page}?ref=${ref}`;
}

function MethodTab({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn("focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded text-sm font-medium transition-colors", active ? "bg-panel shadow-sm" : "text-muted-foreground hover:text-foreground")}
    >
      {icon}
      {children}
    </button>
  );
}

function Step({ n }: { n: number }) {
  return <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-primary">{n}</span>;
}

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn("truncate text-lg font-semibold", mono && "font-mono tabular-nums")}>{value}</p>
      </div>
      <button
        type="button"
        onClick={() => navigator.clipboard?.writeText(value.replace(/[₦,]/g, "")).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}
        className="focus-ring inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-border px-3 text-xs font-medium hover:bg-card"
      >
        <Copy className="size-3.5" /> {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

const KYC_KEY = "orcinus:kyc";
type KycState = { status: string; sessionId: string | null; maskedPhone: string | null; message: string | null; customer: string };

function BankPanel({ inv, onInvoice }: { inv: Invoice; onInvoice: (i: Invoice) => void }) {
  const b = inv.bank;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [step, setStep] = useState<"start" | "id" | "otp">("start");
  const [idType, setIdType] = useState<"BVN" | "NIN">("BVN");
  const [idNumber, setIdNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [kyc, setKyc] = useState<KycState | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (step !== "otp") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  const call = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setErr(null);
      try {
        const r = await fetch(`/api/invoices/${inv.id}/bank`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }).catch(() => null);
        const j = r ? await r.json().catch(() => ({})) : {};
        if (!r?.ok) {
          setErr(j.error ?? "Something went wrong. Try again.");
          return;
        }
        if (j.invoice) {
          if (j.customer) localStorage.setItem(KYC_KEY, j.customer);
          onInvoice(j.invoice);
          return;
        }
        if (j.kyc === "required") {
          localStorage.removeItem(KYC_KEY);
          setStep("id");
          return;
        }
        if (j.kyc) {
          setKyc(j.kyc);
          if (j.kyc.status === "OTP_SENT") {
            setStep("otp");
            setOtp("");
            setResendAt(Date.now() + 60_000);
            setNow(Date.now());
          } else setErr(j.kyc.message ?? "Verification didn't go through. Pay with a token instead.");
          return;
        }
        if (j.resent) {
          setKyc((k) => (k ? { ...k, maskedPhone: j.resent.maskedPhone ?? k.maskedPhone } : k));
          setResendAt(Date.now() + 60_000);
          setNow(Date.now());
        }
      } finally {
        setBusy(false);
      }
    },
    [inv.id, onInvoice],
  );

  const start = () => call({ action: "start", customer: localStorage.getItem(KYC_KEY) });

  if (!b || b.status === "ERROR") {
    if (step === "id")
      return (
        <form
          className="mt-6 rounded-lg bg-panel p-5"
          onSubmit={(e) => {
            e.preventDefault();
            call({ action: "kyc", idType, idNumber });
          }}
        >
          <p className="text-sm font-medium">Verify once to pay by bank</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The bank partner needs your BVN or NIN the first time. We&apos;ll send a code to the phone on that record by WhatsApp.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-md bg-background p-1 text-sm">
            {(["BVN", "NIN"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setIdType(t)}
                className={cn("rounded py-1.5 font-medium transition-colors", idType === t ? "bg-foreground text-background" : "text-muted-foreground")}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={11}
            placeholder={`11-digit ${idType}`}
            value={idNumber}
            onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, "").slice(0, 11))}
            className="mt-3 w-full rounded-md border border-border bg-background px-3 py-2.5 font-mono text-base tabular-nums tracking-wider outline-none focus:border-foreground"
          />
          <Button type="submit" className="mt-3 w-full" disabled={busy || idNumber.length !== 11}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />} Send code
          </Button>
          {err && <p className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">{err}</p>}
          <p className="mt-3 text-xs text-muted-foreground">Checked by PAJ Cash. Orcinus never stores your {idType}.</p>
        </form>
      );
    if (step === "otp" && kyc)
      return (
        <form
          className="mt-6 rounded-lg bg-panel p-5"
          onSubmit={(e) => {
            e.preventDefault();
            call({ action: "otp", sessionId: kyc.sessionId, otp, customer: kyc.customer });
          }}
        >
          <p className="text-sm font-medium">Enter the code</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Sent by WhatsApp to {kyc.maskedPhone ?? "the phone on your ID"}. It lasts 10 minutes.
          </p>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            placeholder="Code"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
            className="mt-4 w-full rounded-md border border-border bg-background px-3 py-2.5 text-center font-mono text-lg tabular-nums tracking-[0.4em] outline-none focus:border-foreground"
          />
          <Button type="submit" className="mt-3 w-full" disabled={busy || otp.length < 4}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} Verify and get account
          </Button>
          {err && <p className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">{err}</p>}
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <button type="button" className="underline-offset-2 hover:underline" onClick={() => setStep("id")}>
              Use a different ID
            </button>
            <button
              type="button"
              disabled={busy || now < resendAt}
              className="underline-offset-2 hover:underline disabled:no-underline disabled:opacity-60"
              onClick={() => call({ action: "resend", sessionId: kyc.sessionId })}
            >
              {now < resendAt ? `Resend in ${Math.ceil((resendAt - now) / 1000)}s` : "Resend code"}
            </button>
          </div>
        </form>
      );
    return (
      <div className="mt-6 rounded-lg bg-panel p-5">
        <p className="text-sm text-muted-foreground">
          Pay {formatFiat(inv.fiat, inv.currency)} from any Nigerian bank app. You&apos;ll get an account number just for this payment.
        </p>
        <Button className="mt-4 w-full" onClick={start} disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Getting an account…
            </>
          ) : (
            <>
              <Building2 className="size-4" /> Get account number
            </>
          )}
        </Button>
        {(err || b?.status === "ERROR") && <p className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">{err ?? "That transfer failed. Get a new account number."}</p>}
      </div>
    );
  }
  return (
    <div className="mt-6 rounded-lg bg-panel p-5">
      <CopyRow label="Amount to send (exactly)" value={formatFiat(b.fiat, "NGN")} />
      <CopyRow label="Account number" value={b.accountNumber} />
      <CopyRow label="Bank" value={b.bankName} mono={false} />
      <CopyRow label="Account name" value={b.accountName} mono={false} />
      <p
        className={cn(
          "mt-4 flex items-center gap-2 rounded-md p-3 text-sm",
          b.status === "PROCESSING" ? "bg-success-soft text-success" : "bg-accent-soft text-primary",
        )}
      >
        <Loader2 className="size-4 shrink-0 animate-spin" />
        {b.status === "PROCESSING" ? "Transfer received. Converting to USDC…" : "Waiting for your transfer. This page updates by itself."}
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        {inv.merchantName} receives about {b.usdc.toFixed(2)} USDC at the bank partner&apos;s rate.
      </p>
    </div>
  );
}

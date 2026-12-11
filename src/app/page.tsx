import { ArrowRight, Banknote, Droplets, QrCode, Send, ShieldCheck, Sparkles } from "lucide-react";
import { DemoButton } from "@/components/demo-button";
import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui/button";
import { fiatPerUsdc } from "@/lib/coingecko";
import { config } from "@/lib/config";
import { CURRENCIES, CURRENCY_CODES, formatFiat, type Currency } from "@/lib/currencies";

export const revalidate = 60;

export default async function Home() {
  const rates = await fiatPerUsdc().catch(() => null);
  const bot = config.TELEGRAM_BOT_USERNAME ? `https://t.me/${config.TELEGRAM_BOT_USERNAME}` : null;
  const demo = Boolean(config.DEMO_MERCHANT_ADDRESS);
  const sample = rates ? { ngn: 15000, usdc: 15000 / rates.NGN } : null;

  return (
    <main className="flex flex-1 flex-col">
      <nav className="container-page flex h-16 items-center justify-between">
        <Logo />
        <div className="flex items-center gap-1">
          <a href="#how" className="focus-ring hidden rounded-full px-4 py-2 text-sm text-muted-foreground hover:text-foreground sm:inline">
            How it works
          </a>
          <a href="#liquidity" className="focus-ring hidden rounded-full px-4 py-2 text-sm text-muted-foreground hover:text-foreground sm:inline">
            Liquidity check
          </a>
          {bot && (
            <ButtonLink href={bot} className="min-h-10 px-5 text-sm">
              Open Orca
            </ButtonLink>
          )}
        </div>
      </nav>

      {/* ---------------------------------------------------------- hero */}
      <section className="container-page grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <Sparkles className="size-3.5" /> Solana Pay checkout, run from Telegram
          </p>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight md:text-5xl lg:text-6xl">Price in your currency. Get paid in any token.</h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Charge in naira, euros, pounds, dollars, ringgit or pesos. Your customer pays with whatever Solana token they hold. You receive USDC, or naira straight
            into your Nigerian bank.
          </p>
          <div className="mt-8 flex flex-wrap items-start gap-3">
            {bot ? (
              <ButtonLink href={bot}>
                <Send className="size-4" /> Start selling with Orca
              </ButtonLink>
            ) : null}
            {demo && <DemoButton variant={bot ? "ghost" : "primary"} className={bot ? "border border-border" : ""} />}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">No sign-up. No custody: payments go straight from the customer to you, in one transaction.</p>
        </div>

        {/* A charge, as the merchant sees it in Telegram */}
        <div className="relative mx-auto w-full max-w-sm">
          <div className="rounded-4xl bg-inverse p-5 text-inverse-foreground shadow-sm" style={{ background: "var(--gradient-dark)" }}>
            <p className="text-xs text-inverse-muted">Orca 🐋 · Telegram</p>
            <div className="mt-3 ml-auto w-fit rounded-2xl rounded-br-md bg-accent px-4 py-2 font-mono text-sm">15000 jollof rice</div>
            <div className="mt-3 rounded-2xl rounded-bl-md bg-white/10 p-4">
              <div className="flex aspect-square items-center justify-center rounded-xl bg-white">
                <QrCode className="size-24 text-black" strokeWidth={1.2} />
              </div>
              <p className="mt-3 font-mono text-lg font-semibold">₦15,000 · jollof rice</p>
              <p className="text-sm text-inverse-muted">
                = {sample ? sample.usdc.toFixed(2) : "10.96"} USDC · scan to pay with any token
              </p>
            </div>
            <div className="mt-3 rounded-2xl rounded-bl-md bg-success/20 px-4 py-3 text-sm">
              💸 <span className="font-semibold">₦15,000 received</span>
              <br />
              Paid with 2,481,220 BONK → {sample ? sample.usdc.toFixed(2) : "10.96"} USDC
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- live rates */}
      <section className="border-y border-border bg-panel">
        <div className="container-page py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">1 USDC right now</p>
            <p className="text-xs text-muted-foreground">Live from CoinGecko, refreshed every minute</p>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {CURRENCY_CODES.map((c: Currency) => (
              <li key={c} className="rounded-2xl bg-card px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  {CURRENCIES[c].flag} {c}
                </p>
                <p className="font-mono text-lg font-semibold tabular-nums">{rates ? formatFiat(rates[c], c) : "–"}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ----------------------------------------------------- how */}
      <section id="how" className="container-page py-16 md:py-24">
        <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Three steps, one transaction</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <Step n="1" icon={<Send className="size-5" />} title="Charge in Telegram">
            Type <span className="font-mono">15000 jollof rice</span> to Orca, our Telegram bot. Orcinus prices it in USDC at CoinGecko&apos;s live rate and replies with a Solana Pay QR
            code and a checkout link.
          </Step>
          <Step n="2" icon={<QrCode className="size-5" />} title="Customer pays with anything">
            They scan with Phantom, Solflare or Backpack and pay with SOL, BONK, JUP, USDT or any SPL token. Orcinus picks the best one they hold if they don&apos;t choose.
          </Step>
          <Step n="3" icon={<Banknote className="size-5" />} title="You get USDC, or naira">
            Jupiter swaps it to the exact USDC amount inside the same transaction, straight into your wallet. Nigerian merchants can have it paid out to their bank in
            naira automatically.
          </Step>
        </div>
      </section>

      {/* ------------------------------------------------- liquidity */}
      <section id="liquidity" className="container-page pb-16 md:pb-24">
        <div className="grid gap-8 rounded-4xl p-8 text-inverse-foreground md:grid-cols-2 md:p-12" style={{ background: "var(--gradient-dark)" }}>
          <div>
            <Droplets className="size-8" />
            <h2 className="mt-4 text-3xl font-semibold tracking-tight">Long-tail tokens, without the long-tail risk</h2>
            <p className="mt-4 text-inverse-muted">
              Before a customer can pay with a token, Orcinus checks it against CoinGecko&apos;s onchain data. If the pools are too thin to swap the amount safely, the token is
              refused before anyone signs.
            </p>
          </div>
          <ul className="space-y-4 text-sm">
            <Check title="Pool liquidity">
              Total liquidity across the token&apos;s pools (CoinGecko). At least ${config.MIN_LIQUIDITY_USD.toLocaleString()}, and {config.LIQUIDITY_MULTIPLE}× the payment.
            </Check>
            <Check title="24h volume">Thin trading gets a warning, so nobody is surprised.</Check>
            <Check title="Price impact">Jupiter quotes the exact size; anything above {config.MAX_PRICE_IMPACT_PCT}% is blocked.</Check>
            <Check title="Exact settlement">An exact-output swap: the merchant gets the invoiced USDC, the customer sees the maximum they can pay.</Check>
            <Check title="Ask the bot">
              <span className="font-mono">/check BONK</span> to Orca shows price, liquidity, top pools and the biggest charge it can cover.
            </Check>
          </ul>
        </div>
      </section>

      {/* --------------------------------------------------- bank */}
      <section className="container-page pb-16 md:pb-24">
        <div className="grid items-center gap-8 rounded-4xl bg-card p-8 md:grid-cols-[1fr_auto] md:p-12">
          <div>
            <p className="text-sm font-medium text-muted-foreground">🇳🇬 For Nigerian merchants</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Crypto in, naira out</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">
              Link your bank account with Orca (the name is confirmed with your bank). Every payment settles to your account&apos;s own Solana deposit address and is paid
              out in naira automatically, priced at the payout rate so the full amount lands. Built on the cash-out rails from Paya.
            </p>
          </div>
          {bot && (
            <ButtonLink href={bot}>
              Link my bank <ArrowRight className="size-4" />
            </ButtonLink>
          )}
        </div>
      </section>

      <footer className="mt-auto border-t border-border">
        <div className="container-page flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted-foreground">
          <Logo className="text-foreground" />
          <p>
            Prices, fiat rates and liquidity:{" "}
            <a href="https://www.coingecko.com/en/api" className="underline" target="_blank" rel="noreferrer">
              Data by CoinGecko
            </a>{" "}
            · Swaps by Jupiter · Payments by Solana Pay
          </p>
          <p className="inline-flex items-center gap-1">
            <ShieldCheck className="size-4" /> Non-custodial
          </p>
        </div>
      </footer>
    </main>
  );
}

function Step({ n, icon, title, children }: { n: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-4xl bg-card p-6">
      <div className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-full bg-panel">{icon}</span>
        <span className="font-mono text-sm text-muted-foreground">0{n}</span>
      </div>
      <h3 className="mt-8 text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function Check({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <ShieldCheck className="mt-0.5 size-4 shrink-0" />
      <span>
        <span className="font-medium">{title}.</span> <span className="text-inverse-muted">{children}</span>
      </span>
    </li>
  );
}

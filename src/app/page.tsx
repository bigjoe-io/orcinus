import { ArrowRight, Droplets, Globe2, Plus, QrCode, Send, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { DemoButton } from "@/components/demo-button";
import { Coin, CoinOrbit } from "@/components/landing/coins";
import { ScrollMotion } from "@/components/landing/motion";
import { CheckoutScreen, PhoneFrame, TelegramChat } from "@/components/landing/phone";
import { Logo, LogoMark } from "@/components/logo";
import { ButtonLink } from "@/components/ui/button";
import { fiatPerUsdc } from "@/lib/coingecko";
import { config } from "@/lib/config";
import { CURRENCIES, CURRENCY_CODES, formatFiat, type Currency } from "@/lib/currencies";

export const revalidate = 60;

const GITHUB = "https://github.com/bigjoe-io/orcinus";

export default async function Home() {
  const rates = await fiatPerUsdc().catch(() => null);
  const bot = `https://t.me/${config.TELEGRAM_BOT_USERNAME || "OrcinusPayBot"}`;
  const demo = Boolean(config.DEMO_MERCHANT_ADDRESS);
  const usdcFor15k = rates ? (15000 / rates.NGN).toFixed(2) : "10.96";

  return (
    <main className="flex flex-1 flex-col overflow-x-clip bg-white">
      <ScrollMotion />
      {/* ------------------------------------------------------------ hero */}
      <section className="p-2 md:p-3">
        <div className="relative overflow-hidden rounded-[2rem] md:rounded-[2.5rem]" style={{ background: "var(--gradient-peach)" }}>
          <nav className="container-page relative z-10 flex h-16 items-center justify-between md:h-20">
            <Logo />
            <div className="hidden items-center gap-1 text-sm md:flex">
              <a href="#how" className="focus-ring rounded-full px-4 py-2 text-ink/70 hover:text-ink">
                How it works
              </a>
              <a href="#liquidity" className="focus-ring rounded-full px-4 py-2 text-ink/70 hover:text-ink">
                Liquidity check
              </a>
              <a href="#faq" className="focus-ring rounded-full px-4 py-2 text-ink/70 hover:text-ink">
                FAQs
              </a>
            </div>
            <ButtonLink href={bot} className="min-h-10 px-5 text-sm">
              Open Orca
            </ButtonLink>
          </nav>

          <div className="container-page relative z-10 flex flex-col items-center pt-8 text-center md:pt-12">
            <div className="parallax-up relative z-20 flex flex-col items-center">
            <div className="flex flex-wrap justify-center gap-2 text-[11px] font-medium text-ink/70">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 backdrop-blur">
                <Zap className="size-3 text-primary" /> Built on Solana Pay
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 backdrop-blur">
                <Sparkles className="size-3 text-primary" /> Live data by CoinGecko
              </span>
            </div>
            <h1 className="mt-6 text-5xl leading-[1.02] font-semibold tracking-tight text-ink md:text-7xl">
              Any Token.
              <br />
              Your Price.
            </h1>
            <p className="mt-5 max-w-md text-base text-ink/70 md:text-lg">
              Charge in naira, euros or pounds. Customers pay with whatever Solana token they hold. You receive USDC, or naira in your bank.
            </p>
            <div className="mt-7 flex flex-wrap items-start justify-center gap-3">
              <ButtonLink href={bot}>
                <Send className="size-4" /> Start selling with Orca
              </ButtonLink>
              {demo && <DemoButton className="bg-white/80 text-ink hover:bg-white" />}
            </div>
            </div>

            <div className="relative mt-24 h-[480px] w-full max-w-[300px] md:h-[500px]">
              <div className="absolute inset-x-0 top-[300px] z-0 scale-[0.6] text-ink md:scale-100">
                <CoinOrbit coins={["SOL", "USDC", "BONK", "JUP", "₦", "WIF", "USDT", "PYTH"]} radius={250} size={52} seconds={70} scrollFactor={0.08} />
                <CoinOrbit coins={["€", "RAY", "JTO", "£", "SOL", "BONK", "USDC", "JUP", "WIF", "₦"]} radius={380} size={38} seconds={110} scrollFactor={0.05} reverse className="opacity-70" />
              </div>
              <PhoneFrame className="absolute top-0 left-0 z-10">
                <TelegramChat usdc={usdcFor15k} />
              </PhoneFrame>
            </div>
          </div>

          <div className="relative z-10 bg-navy py-3 text-center text-sm font-medium text-white">Get paid in anything. Keep your price.</div>
        </div>
      </section>

      {/* ------------------------------------------------- dark: the QR cards */}
      <section id="how" className="relative overflow-hidden text-white" style={{ background: "var(--gradient-dark)" }}>
        <RisingCoins />
        <div className="relative container-page flex flex-col items-center py-20 text-center md:py-28">
          <h2 data-reveal className="text-4xl font-semibold tracking-tight md:text-5xl">A checkout built for your counter</h2>
          <p className="mt-4 max-w-xl text-white/70">One QR code at the till, on a receipt or in a chat. It works with every major Solana wallet.</p>
          <ButtonLink href={bot} variant="inverse" className="mt-7 min-h-10 bg-white px-5 text-sm text-ink hover:bg-white/90">
            Create a charge
          </ButtonLink>

          <div data-reveal="fan" className="relative mt-16 flex items-end justify-center">
            <PayCard currency="NGN" amount="₦15,000" note="Jollof rice" className="fan-card z-0 translate-x-6 -rotate-8 md:translate-x-10" tone="orange" />
            <PayCard currency="EUR" amount="€12.50" note="Flat white" className="fan-card z-10 -translate-y-6" tone="navy" />
            <PayCard currency="GBP" amount="£8.00" note="Bus fare" className="fan-card z-0 -translate-x-6 rotate-8 md:-translate-x-10" tone="orange" />
            <span className="absolute -top-8 right-0 hidden rotate-6 font-mono text-xs text-primary md:block">scan me ↙</span>
          </div>

          <p className="mt-14 text-xs text-white/60">Scan to pay with</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-semibold">
            {["Phantom", "Solflare", "Backpack"].map((w) => (
              <span key={w} className="rounded-lg bg-white px-3 py-1.5 text-ink">
                {w}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------- split: charge in one message */}
      <section className="container-page grid items-center gap-12 py-20 md:grid-cols-2 md:py-28">
        <div data-reveal="left" className="md:pl-12">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight text-ink md:text-5xl">
            Charge in
            <br />
            one message
          </h2>
          <p className="mt-4 max-w-sm text-ink/70">
            Type <span className="font-mono text-ink">15000 jollof rice</span> to Orca. It prices the sale at CoinGecko&apos;s live rate and sends back a Solana Pay QR code with a
            checkout link. When the customer pays, Orca tells you which token they used.
          </p>
          <ButtonLink href={bot} className="mt-7 min-h-10 px-5 text-sm">
            Try it on Telegram
          </ButtonLink>
        </div>
        <div className="flex justify-center">
          <div data-reveal="scale" style={{ "--d": "150ms" } as React.CSSProperties} className="flex w-full max-w-md justify-center rounded-[2.5rem] bg-[#f6efe9] px-6 pt-10">
            <div className="h-[420px] overflow-hidden">
              <PhoneFrame>
                <CheckoutScreen />
              </PhoneFrame>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------- split: liquidity check */}
      <section id="liquidity" className="container-page grid items-center gap-12 pb-20 md:grid-cols-2 md:pb-28">
        <div className="order-2 flex justify-center md:order-1">
          <div data-reveal="left" className="relative w-full max-w-md">
            <span className="absolute -top-8 left-2 -rotate-6 font-mono text-xs text-primary">checked before you sign ↘</span>
            <div className="rounded-[2rem] bg-ink p-6 text-white shadow-xl">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-white/10">
                  <Droplets className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Liquidity check</p>
                  <p className="text-xs text-white/60">BONK · ₦15,000 payment</p>
                </div>
              </div>
              <dl className="mt-6 space-y-3 text-sm">
                <Row label="Pool liquidity (CoinGecko)" value="$1.30M" ok />
                <Row label="24h volume (CoinGecko)" value="$386.8K" ok />
                <Row label="Price impact (Jupiter)" value="0.29%" ok />
                <Row label="Route" value="Raydium CLMM → USDC" />
              </dl>
              <p className="mt-6 flex items-center gap-2 rounded-2xl bg-success/20 px-4 py-3 text-sm text-[#86efac]">
                <ShieldCheck className="size-4" /> Safe to accept. The merchant gets exactly 10.96 USDC.
              </p>
            </div>
          </div>
        </div>
        <div data-reveal="right" className="order-1 md:order-2 md:pl-8">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight text-ink md:text-5xl">
            Long tail,
            <br />
            no long-tail risk
          </h2>
          <p className="mt-4 max-w-sm text-ink/70">
            Before anyone signs, Orcinus checks the token against CoinGecko&apos;s onchain data: pool liquidity, 24h volume, and the price impact of this exact payment. Tokens too
            thin to swap safely are refused.
          </p>
          <ButtonLink href={bot} className="mt-7 min-h-10 px-5 text-sm">
            Ask Orca: /check BONK
          </ButtonLink>
        </div>
      </section>

      {/* ------------------------------------------- sunset: seven currencies */}
      <section className="relative overflow-hidden" style={{ background: "var(--gradient-sunset)" }}>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(60%_80%_at_50%_100%,rgb(255_200_150/0.6),transparent)]" />
        <div className="parallax-slow pointer-events-none absolute inset-0">
          <CoinOrbit coins={["₦", "€", "£", "USDC", "₦", "€", "£", "USDC"]} radius={620} size={44} seconds={140} scrollFactor={0.04} ring={false} className="opacity-50" />
        </div>
        <div className="container-page relative flex flex-col items-center py-20 text-center md:py-28">
          <h2 data-reveal className="text-4xl font-semibold tracking-tight text-white md:text-5xl">Prices have no borders</h2>
          <p className="mt-4 max-w-lg text-white/80">Price in seven currencies. Every charge is converted at CoinGecko&apos;s live rate, refreshed every minute.</p>
          <a href="#rates" className="focus-ring mt-7 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink">
            See live rates
          </a>

          <div id="rates" data-reveal="scale" className="mt-14 w-full max-w-2xl rounded-[2rem] border border-white/30 bg-white/15 p-5 text-left text-white backdrop-blur-xl md:p-7">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-medium">🇳🇬 NGN · per 1 USDC</span>
              <span className="text-xs text-white/70">CoinGecko</span>
            </div>
            <p className="mt-4 font-mono text-4xl font-semibold tabular-nums md:text-5xl">{rates ? formatFiat(rates.NGN, "NGN") : "–"}</p>
            <ul className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CURRENCY_CODES.filter((c) => c !== "NGN").map((c: Currency) => (
                <li key={c} className="rounded-2xl bg-white/15 px-3 py-2">
                  <p className="text-[11px] text-white/70">
                    {CURRENCIES[c].flag} {c}
                  </p>
                  <p className="font-mono text-sm font-semibold tabular-nums">{rates ? formatFiat(rates[c], c) : "–"}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ dark: globe */}
      <section className="relative overflow-hidden bg-[#06070b] text-white">
        <div className="container-page flex flex-col items-center py-20 text-center md:py-28">
          <h2 data-reveal className="text-4xl font-semibold tracking-tight md:text-5xl">Paid from anywhere</h2>
          <p className="mt-4 max-w-lg text-white/70">A customer in Manila can pay a shop in Lagos with JUP. It settles on Solana in seconds, in one transaction.</p>
          <a href={bot} className="focus-ring mt-7 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink">
            Start now
          </a>
          <Globe />
        </div>
      </section>

      {/* ----------------------------------------------- our promise */}
      <section className="container-page py-20 text-center md:py-28">
        <span className="rounded-full bg-ink px-3 py-1 text-[11px] font-medium text-white">Our promise</span>
        <h2 data-reveal className="mt-5 text-4xl font-semibold tracking-tight text-ink md:text-5xl">Your money, never ours</h2>
        <p className="mx-auto mt-4 max-w-xl text-ink/70">
          Orcinus never holds funds. The customer&apos;s wallet swaps and pays you directly, in a single transaction you can check on Solscan.
        </p>
        <div className="mt-12 grid gap-3 overflow-hidden rounded-[2rem] bg-ink p-3 text-left md:grid-cols-4">
          <Promise d={0} icon={<Globe2 className="size-5" />} big="7" label="currencies to price in" />
          <Promise d={120} icon={<Sparkles className="size-5" />} big="Any" label="liquid SPL token accepted" />
          <Promise d={240} icon={<Zap className="size-5" />} big="1" label="transaction: swap + pay" />
          <Promise d={360} icon={<ShieldCheck className="size-5" />} big="0" label="custody. Funds go straight to you" />
        </div>
      </section>

      {/* ------------------------------------------- orange: who it's for */}
      <section className="bg-ink text-white">
        <div className="container-page py-20 text-center md:py-28">
          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-ink">Made for</span>
          <h2 data-reveal className="mt-5 text-4xl font-semibold tracking-tight md:text-5xl">Every kind of counter</h2>
          <p className="mx-auto mt-4 max-w-lg text-white/70">A few ways sellers can use Orcinus.</p>
          <div className="mt-12 grid gap-4 text-left md:grid-cols-3">
            <UseCase d={0} who="Food vendor · Lagos" icon="🍛">
              Prices in naira. Customers pay with SOL or BONK. Every sale is paid into a Nigerian bank account in naira, automatically.
            </UseCase>
            <UseCase d={120} who="Café · Berlin" icon="☕">
              Prices a flat white at €3.20. Tourists pay with whatever they hold. The café keeps USDC in its own wallet.
            </UseCase>
            <UseCase d={240} who="Freelancer · Manila" icon="💻">
              Sends a ₱12,000 checkout link in Telegram. The client pays with JUP, and the freelancer receives exactly the invoiced USDC.
            </UseCase>
            <UseCase d={0} who="Market stall · Kuala Lumpur" icon="🛍️">
              Shows the QR code on a phone at the stall. Orca pings the moment a payment lands.
            </UseCase>
            <UseCase d={120} who="Tutor · Toronto" icon="📚">
              Charges C$40 a session. Orca&apos;s /sales shows who paid and with which token.
            </UseCase>
            <UseCase d={240} who="Merch table · Sydney" icon="🎸">
              Fans pay with WIF. Orca refuses any token too thin to swap.
            </UseCase>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- FAQ */}
      <section id="faq" className="container-page py-20 md:py-28">
        <div className="text-center">
          <span className="rounded-full bg-ink px-3 py-1 text-[11px] font-medium text-white">FAQs</span>
          <h2 data-reveal className="mt-5 text-4xl leading-tight font-semibold tracking-tight text-ink md:text-5xl">
            You have questions.
            <br />
            We have answers.
          </h2>
        </div>
        <div className="mx-auto mt-12 max-w-3xl space-y-3">
          <Faq q="What do I need to start selling?">
            A Telegram account. Open Orca, pick your currency, then choose where money goes: your Solana wallet, a new wallet Orca makes for you, or (in Nigeria) your bank account.
          </Faq>
          <Faq q="Which tokens can customers pay with?">
            Any SPL token with enough liquidity: SOL, USDC, USDT, JUP, BONK, WIF, JTO and the long tail. Orcinus checks every token&apos;s pools on CoinGecko before it accepts it.
          </Faq>
          <Faq q="How does the liquidity check work?">
            It reads the token&apos;s total pool liquidity and 24h volume from CoinGecko, and gets Jupiter&apos;s price impact for the exact payment. A token needs at least $
            {config.MIN_LIQUIDITY_USD.toLocaleString()} of liquidity, and {config.LIQUIDITY_MULTIPLE}× the payment size. Price impact over {config.MAX_PRICE_IMPACT_PCT}% is refused.
          </Faq>
          <Faq q="How much do I receive?">
            Exactly the invoiced USDC. The swap is exact-output, so price movement is on the customer&apos;s side of the trade (up to 1% slippage, shown before they sign).
          </Faq>
          <Faq q="How do naira payouts work?">
            Link a Nigerian bank account with Orca, and the account name is confirmed with your bank. Payments settle to your account&apos;s own Solana deposit address with PAJ Cash and
            are paid out in naira automatically.
          </Faq>
          <Faq q="Does Orcinus hold my money?">
            No. The customer&apos;s wallet signs one transaction that swaps and pays you directly. Orcinus only builds the transaction and watches for it to land.
          </Faq>
        </div>
        <div className="mt-10 text-center">
          <ButtonLink href={GITHUB} className="min-h-10 px-5 text-sm">
            Read the docs
          </ButtonLink>
        </div>
      </section>

      {/* ------------------------------------------------- CTA + footer */}
      <section className="px-2 md:px-3">
        <div className="relative overflow-hidden rounded-t-[2rem] bg-ink md:rounded-t-[2.5rem]">
          <RisingCoins />
          <div className="relative container-page flex flex-col items-center py-16 text-center text-white md:py-24">
            <h2 data-reveal className="text-4xl font-semibold tracking-tight md:text-6xl">Start selling with Orca</h2>
            <p className="mt-4 max-w-md text-white/70">Setup takes a minute. No sign-up form, and no Orcinus fees during the beta.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <ButtonLink href={bot} variant="inverse" className="bg-white text-ink hover:bg-white/90">
                Open Orca on Telegram <ArrowRight className="size-4" />
              </ButtonLink>
              {demo && <DemoButton className="border border-white/40 text-white hover:bg-white/10" />}
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-navy text-white">
        <div className="container-page grid gap-10 py-16 sm:grid-cols-2 md:grid-cols-5">
          <div>
            <Logo light />
            <p className="mt-3 text-sm text-white/60">Get paid in anything.</p>
          </div>
          <FooterCol title="Product" links={[["Orca on Telegram", bot], ["How it works", "#how"], ["Liquidity check", "#liquidity"], ["Live rates", "#rates"]]} />
          <FooterCol title="Developers" links={[["GitHub", GITHUB], ["Solana Pay", "https://docs.solanapay.com"], ["README", `${GITHUB}#readme`]]} />
          <FooterCol title="Powered by" links={[["CoinGecko API", "https://www.coingecko.com/en/api"], ["Jupiter", "https://jup.ag"], ["PAJ Cash", "https://paj.cash"]]} />
          <FooterCol title="Help" links={[["FAQs", "#faq"], ["Message Orca", bot]]} />
        </div>
        <div className="container-page flex flex-wrap items-center justify-between gap-4 border-t border-white/10 py-8 text-xs text-white/50">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="size-5" /> Orcinus · Built for Long Tail, a Solana hackathon by CoinGecko API × Superteam
          </span>
          <span>
            Prices, fiat rates and liquidity:{" "}
            <a href="https://www.coingecko.com/en/api" className="underline" target="_blank" rel="noreferrer">
              Data by CoinGecko
            </a>
          </span>
        </div>
      </footer>
    </main>
  );
}

/* ---------------------------------------------------------------- parts */

function PayCard({ currency, amount, note, tone, className }: { currency: Currency; amount: string; note: string; tone: "orange" | "navy"; className?: string }) {
  const orange = tone === "orange";
  return (
    <div
      className={`relative flex h-64 w-40 shrink-0 flex-col rounded-3xl p-4 text-left shadow-2xl md:h-80 md:w-52 ${className ?? ""}`}
      style={{ background: orange ? "var(--gradient-orange)" : "linear-gradient(160deg,#18264f 0%,#0a1230 100%)" }}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
          <LogoMark className="size-4" color={orange ? "#ffffff" : "#f2652a"} /> Orcinus
        </span>
        <span className="text-[10px] text-white/70">
          {CURRENCIES[currency].flag} {currency}
        </span>
      </div>
      <div className="mt-4 flex flex-1 items-center justify-center rounded-2xl bg-white p-3">
        <QrCode className="size-full text-ink" strokeWidth={1.1} />
      </div>
      <p className="mt-3 font-mono text-lg font-semibold text-white">{amount}</p>
      <p className="text-[11px] text-white/70">{note} · any token</p>
    </div>
  );
}

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
      <dt className="text-white/60">{label}</dt>
      <dd className="flex items-center gap-1.5 font-mono">
        {value}
        {ok && <ShieldCheck className="size-3.5 text-[#86efac]" />}
      </dd>
    </div>
  );
}

function Globe() {
  const pins: [string, string, string][] = [
    ["🇳🇬 NGN", "52%", "58%"],
    ["🇬🇧 GBP", "46%", "30%"],
    ["🇪🇺 EUR", "60%", "34%"],
    ["🇨🇦 CAD", "18%", "28%"],
    ["🇵🇭 PHP", "84%", "52%"],
    ["🇲🇾 MYR", "78%", "64%"],
    ["🇦🇺 AUD", "80%", "80%"],
  ];
  return (
    <div data-reveal="scale" className="relative mt-20 size-[260px] md:size-[400px]" aria-hidden="true">
      <div className="absolute inset-0 rounded-full shadow-[0_0_80px_10px_rgb(255_255_255/0.12),inset_0_0_60px_rgb(255_255_255/0.08)] ring-2 ring-white/70" />
      <div
        className="orca-spin absolute inset-3 rounded-full opacity-40"
        style={{
          backgroundImage: "radial-gradient(rgb(255 255 255 / 0.55) 1.2px, transparent 1.4px)",
          backgroundSize: "12px 12px",
          maskImage: "radial-gradient(circle, black 60%, transparent 72%)",
        }}
      />
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.12),transparent_55%)]" />
      {pins.map(([t, x, y]) => (
        <span key={t} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-ink shadow" style={{ left: x, top: y }}>
          {t}
        </span>
      ))}
      <span className="absolute top-1/2 left-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary shadow-[0_0_40px_rgb(242_101_42/0.7)]">
        <LogoMark className="size-6" color="#ffffff" />
      </span>
      <span className="absolute -right-6 bottom-10 rotate-12 font-mono text-xs text-primary">USDC lands here ↖</span>
      <div className="absolute inset-0 text-white">
        <CoinOrbit coins={["SOL", "JUP", "BONK", "USDC", "WIF", "RAY"]} radius={240} size={40} seconds={50} scrollFactor={0.1} reverse />
      </div>
    </div>
  );
}

function Promise({ icon, big, label, d = 0 }: { icon: React.ReactNode; big: string; label: string; d?: number }) {
  return (
    <div data-reveal style={{ "--d": `${d}ms` } as React.CSSProperties} className="rounded-[1.5rem] bg-white/10 p-6 text-white">
      <span className="flex size-10 items-center justify-center rounded-full bg-white text-ink">{icon}</span>
      <p className="mt-8 text-5xl font-semibold tracking-tight">{big}</p>
      <p className="mt-1 text-sm text-white/70">{label}</p>
    </div>
  );
}

function UseCase({ who, icon, children, d = 0 }: { who: string; icon: string; children: React.ReactNode; d?: number }) {
  return (
    <div data-reveal style={{ "--d": `${d}ms` } as React.CSSProperties} className="rounded-3xl bg-white p-5 text-ink transition-transform hover:-translate-y-1">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-[#f2f2f2] text-lg">{icon}</span>
        <p className="text-sm font-semibold">{who}</p>
      </div>
      <p className="mt-3 text-sm text-ink/70">{children}</p>
    </div>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details data-reveal className="group rounded-2xl border border-[#eee6df] bg-white px-5 open:bg-[#fffaf6]">
      <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl text-sm font-medium text-ink">
        <span className="flex-1">{q}</span>
        <Plus className="size-4 text-ink/40 transition-transform group-open:rotate-45" />
      </summary>
      <p className="pb-5 text-sm text-ink/70">{children}</p>
    </details>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-3 space-y-2 text-sm text-white/60">
        {links.map(([label, href]) => (
          <li key={label}>
            <a href={href} className="hover:text-white">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Coins drifting up through a dark section, each at its own speed and spin. */
function RisingCoins() {
  const coins: [string, number, number, number, number][] = [
    // symbol, left %, size, seconds, delay
    ["SOL", 6, 34, 22, 0],
    ["USDC", 18, 26, 28, -8],
    ["BONK", 31, 30, 24, -15],
    ["JUP", 47, 22, 30, -4],
    ["₦", 61, 32, 26, -19],
    ["WIF", 74, 26, 21, -11],
    ["USDT", 86, 30, 27, -2],
    ["€", 94, 22, 32, -23],
  ];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden opacity-40">
      {coins.map(([sym, left, size, dur, delay]) => (
        <span
          key={`${sym}-${left}`}
          className="orca-float-up absolute -bottom-16"
          style={{ left: `${left}%`, "--dur": `${dur}s`, "--delay": `${delay}s` } as React.CSSProperties}
        >
          <Coin symbol={sym} size={size} />
        </span>
      ))}
    </div>
  );
}

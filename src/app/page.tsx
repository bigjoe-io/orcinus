import { ChevronRight, Plus, QrCode, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { DemoButton } from "@/components/demo-button";
import { Coin, CoinOrbit } from "@/components/landing/coins";
import { ScrollMotion } from "@/components/landing/motion";
import { CheckoutScreen, PhoneFrame, TelegramChat } from "@/components/landing/phone";
import { Logo, LogoMark } from "@/components/logo";
import { fiatPerUsdc } from "@/lib/coingecko";
import { config } from "@/lib/config";
import { CURRENCIES, CURRENCY_CODES, formatFiat, type Currency } from "@/lib/currencies";
import { cn } from "@/lib/utils";

export const revalidate = 60;

const GITHUB = "https://github.com/bigjoe-io/orcinus";
const d = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

export default async function Home() {
  const rates = await fiatPerUsdc().catch(() => null);
  const bot = `https://t.me/${config.TELEGRAM_BOT_USERNAME || "OrcinusPayBot"}`;
  const demo = Boolean(config.DEMO_MERCHANT_ADDRESS);
  const usdcFor15k = rates ? (15000 / rates.NGN).toFixed(2) : "10.96";

  return (
    <div className="flex flex-1 flex-col overflow-x-clip bg-white text-label">
      <ScrollMotion />

      {/* ------------------------------------------------------- global nav */}
      <header className="glass-nav sticky top-0 z-50">
        <nav className="mx-auto flex h-12 max-w-[1024px] items-center justify-between px-5 text-[12px]">
          <Link href="/" className="focus-ring rounded" aria-label="Orcinus home">
            <Logo className="[&>span:last-child]:text-[17px]" />
          </Link>
          <div className="hidden items-center gap-7 text-label/80 md:flex">
            {[
              ["How it works", "#how"],
              ["Features", "#features"],
              ["Sellers", "#sellers"],
              ["Developers", "/developers"],
              ["FAQ", "#faq"],
            ].map(([label, href]) => (
              <a key={href} href={href} className="focus-ring rounded transition-colors hover:text-label">
                {label}
              </a>
            ))}
          </div>
          <a href={bot} className="focus-ring press rounded-full bg-primary px-3.5 py-1 text-[12px] font-medium text-white hover:bg-[#e05a22]">
            Open Orca
          </a>
        </nav>
      </header>

      <main>
        {/* -------------------------------------------------------------- hero */}
        <section className="relative isolate overflow-hidden pt-14 text-center md:pt-20">
          <div className="hero-copy relative z-20 mx-auto flex max-w-[980px] flex-col items-center px-5">
            <p className="type-eyebrow text-primary">Orcinus</p>
            <h1 className="type-hero mt-2">
              Any token.
              <br />
              Your price.
            </h1>
            <p className="type-lead mt-5 max-w-[30ch] text-label-2">Charge in naira, euros or pounds. Customers pay with any Solana token. You keep USDC.</p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
              <a href={bot} className="focus-ring press inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-[17px] font-medium text-white hover:bg-[#e05a22]">
                Start selling
              </a>
              {demo && <DemoButton label="Try a live checkout ›" className="min-h-11 rounded-full px-0 text-[17px] font-normal text-link hover:bg-transparent hover:underline" />}
            </div>
          </div>

          <div className="relative mx-auto mt-20 h-[540px] w-full max-w-[300px] md:mt-36 md:h-[600px]">
            <div className="absolute inset-x-0 top-[290px] -z-10 scale-[0.62] text-label md:scale-100">
              <CoinOrbit coins={["SOL", "USDC", "BONK", "JUP", "₦", "WIF", "USDT", "PYTH"]} radius={255} size={58} seconds={90} scrollFactor={0.08} />
              <CoinOrbit coins={["€", "RAY", "JTO", "£", "SOL", "BONK", "USDC", "JUP", "WIF", "₦"]} radius={390} size={42} seconds={140} scrollFactor={0.05} reverse />
            </div>
            <div className="hero-device absolute top-0 left-0 z-10">
              <PhoneFrame>
                <TelegramChat usdc={usdcFor15k} />
              </PhoneFrame>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------- how it works */}
        <section id="how" className="scroll-mt-12 bg-black text-white">
          <div className="mx-auto flex max-w-[1024px] flex-col items-center px-5 py-24 text-center md:py-32">
            <p data-reveal className="type-eyebrow text-primary">
              Checkout
            </p>
            <h2 data-reveal style={d(80)} className="type-title mt-2">
              One QR code.
              <br />
              Every wallet.
            </h2>
            <p data-reveal style={d(160)} className="type-lead mt-5 max-w-[34ch] text-[#a1a1a6]">
              At the till, on a receipt or in a chat. Customers scan with their phone camera and pay in the browser or in Phantom, Solflare or Backpack.
            </p>

            <div data-reveal="fan" className="relative mt-16 flex items-end justify-center">
              <PayCard currency="NGN" amount="₦15,000" note="Jollof rice" tone="orange" className="fan-card z-0 translate-x-6 -rotate-8 md:translate-x-10" />
              <PayCard currency="EUR" amount="€12.50" note="Flat white" tone="graphite" className="fan-card z-10 -translate-y-6" />
              <PayCard currency="GBP" amount="£8.00" note="Bus fare" tone="orange" className="fan-card z-0 -translate-x-6 rotate-8 md:-translate-x-10" />
            </div>

            <ol className="mt-20 grid w-full gap-10 text-left md:grid-cols-3 md:gap-8">
              {[
                ["Type the amount", "Send 15000 jollof rice to Orca. It prices the sale at CoinGecko's live rate and replies with a QR code."],
                ["They pay their way", "Any liquid Solana token, swapped in the same transaction. Or a naira bank transfer from any Nigerian bank app."],
                ["You keep USDC", "Exactly the invoiced amount lands in your wallet, or goes to your bank in naira. Orca tells you the moment it does."],
              ].map(([t, body], i) => (
                <li key={t} data-reveal style={d(i * 100)} className="border-t border-white/15 pt-5">
                  <p className="font-mono text-[13px] text-primary">0{i + 1}</p>
                  <p className="mt-2 text-[21px] font-semibold tracking-[-0.015em]">{t}</p>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#a1a1a6]">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* --------------------------------------------------- feature tiles */}
        <section id="features" className="scroll-mt-12 bg-apple-gray">
          <div className="mx-auto max-w-[1120px] px-4 py-24 md:py-32">
            <h2 data-reveal className="type-title px-1 text-center">
              Built for how
              <br className="md:hidden" /> you sell.
            </h2>

            <div className="mt-14 grid gap-4 md:grid-cols-6">
              {/* Charge in one message */}
              <Tile className="bg-white md:col-span-3" reveal={0}>
                <p className="type-eyebrow text-primary">Telegram</p>
                <h3 className="type-tile mt-1">Charge in one message.</h3>
                <p className="mt-3 max-w-[34ch] text-[17px] leading-snug text-label-2">No app to install, no dashboard to learn. Orca lives in the chat you already use.</p>
                <div className="mt-8 flex justify-center">
                  <div className="h-[330px] overflow-hidden">
                    <PhoneFrame>
                      <CheckoutScreen />
                    </PhoneFrame>
                  </div>
                </div>
              </Tile>

              {/* Liquidity check */}
              <Tile className="bg-black text-white md:col-span-3" reveal={100}>
                <p className="type-eyebrow text-primary">Liquidity check</p>
                <h3 className="type-tile mt-1">Long tail. No long-tail risk.</h3>
                <p className="mt-3 max-w-[36ch] text-[17px] leading-snug text-[#a1a1a6]">
                  Before anyone signs, the token is checked against CoinGecko&apos;s onchain pools. Tokens too thin to swap safely are refused.
                </p>
                <dl className="mt-10 divide-y divide-white/10 text-[15px]">
                  <Row label="Pool liquidity" value="$1.30M" ok />
                  <Row label="24h volume" value="$386.8K" ok />
                  <Row label="Price impact" value="0.29%" ok />
                  <Row label="Route" value="Raydium → USDC" />
                </dl>
                <p className="mt-6 flex items-center gap-2 text-[15px] text-[#30d158]">
                  <ShieldCheck className="size-4" /> BONK accepted for ₦15,000
                </p>
              </Tile>

              {/* Live rates */}
              <Tile id="rates" className="bg-primary text-white md:col-span-4" reveal={0}>
                <p className="type-eyebrow text-white/80">Seven currencies</p>
                <h3 className="type-tile mt-1">Your price, at today&apos;s rate.</h3>
                <p className="mt-8 text-[13px] text-white/75">1 USDC in naira · Data by CoinGecko</p>
                <p className="mt-1 font-mono text-[clamp(2.75rem,6vw,4rem)] leading-none font-semibold tracking-[-0.04em] tabular-nums">
                  {rates ? formatFiat(rates.NGN, "NGN") : "–"}
                </p>
                <ul className="mt-8 grid grid-cols-3 gap-x-4 gap-y-4 sm:grid-cols-6">
                  {CURRENCY_CODES.filter((c) => c !== "NGN").map((c: Currency) => (
                    <li key={c}>
                      <p className="text-[12px] text-white/75">{c}</p>
                      <p className="font-mono text-[15px] font-semibold tabular-nums">{rates ? formatFiat(rates[c], c) : "–"}</p>
                    </li>
                  ))}
                </ul>
              </Tile>

              {/* Naira bank */}
              <Tile className="bg-white md:col-span-2" reveal={100}>
                <p className="type-eyebrow text-primary">Nigeria</p>
                <h3 className="type-tile mt-1">Naira, both ways.</h3>
                <p className="mt-3 text-[17px] leading-snug text-label-2">
                  Customers can pay by bank transfer from OPay or any bank app. You can cash out to your bank, automatically.
                </p>
                <div className="mt-8 flex items-end gap-3">
                  <Coin symbol="₦" size={64} tilt={-16} />
                  <Coin symbol="USDC" size={52} tilt={16} scrollTurn={-0.25} />
                </div>
              </Tile>

              {/* Stats */}
              <Stat className="md:col-span-2" big="0" label="Custody. Money goes straight from the customer's wallet to yours." reveal={0} />
              <Stat className="md:col-span-2" big="1" label="Transaction. The swap and the payment happen together." reveal={80} />
              <Stat className="md:col-span-2" big="Any" label="Liquid Solana token, checked live before it's accepted." reveal={160} />

              {/* Globe */}
              <Tile className="overflow-hidden bg-black text-white md:col-span-6" reveal={0}>
                <div className="grid items-center gap-10 md:grid-cols-2">
                  <div>
                    <p className="type-eyebrow text-primary">Global</p>
                    <h3 className="type-tile mt-1">Paid from anywhere.</h3>
                    <p className="mt-3 max-w-[36ch] text-[17px] leading-snug text-[#a1a1a6]">
                      A customer in Manila can pay a shop in Lagos with JUP. It settles on Solana in seconds, in one transaction.
                    </p>
                    <a href={bot} className="focus-ring mt-6 inline-flex items-center text-[17px] text-[#ff8a52] hover:underline">
                      Start selling <ChevronRight className="size-4" />
                    </a>
                  </div>
                  <Globe />
                </div>
              </Tile>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------- sellers gallery */}
        <section id="sellers" className="scroll-mt-12 py-24 md:py-32">
          <div className="mx-auto max-w-[1120px] px-5">
            <h2 data-reveal className="type-title">Every kind of counter.</h2>
          </div>
          <ul className="gallery mt-12 flex gap-5 overflow-x-auto px-[max(1.25rem,calc((100vw_-_1120px)/2_+_1.25rem))] scroll-px-[max(1.25rem,calc((100vw_-_1120px)/2_+_1.25rem))] pb-4">
            {(
              [
                ["NGN", "Food vendor", "Lagos", "Prices in naira. Customers pay with SOL or BONK, or by bank transfer. Every sale is paid to a Nigerian bank account.", "₦"],
                ["EUR", "Café", "Berlin", "A flat white at €3.20. Tourists pay with whatever they hold. The café keeps USDC in its own wallet.", "€"],
                ["PHP", "Freelancer", "Manila", "Sends a ₱12,000 checkout link in Telegram. The client pays with JUP; the freelancer receives exactly the invoice.", "JUP"],
                ["MYR", "Market stall", "Kuala Lumpur", "Shows the QR code on a phone at the stall. Orca pings the moment a payment lands.", "SOL"],
                ["CAD", "Tutor", "Toronto", "Charges C$40 a session. /sales shows who paid and with which token.", "USDC"],
                ["AUD", "Merch table", "Sydney", "Fans pay with WIF. Orca refuses any token too thin to swap.", "WIF"],
              ] as const
            ).map(([cur, who, city, body, coin], i) => (
              <li key={cur} data-reveal style={d(i * 60)} className="flex w-[300px] shrink-0 flex-col rounded-[20px] bg-apple-gray p-7 md:w-[340px]">
                <p className="font-mono text-[13px] font-medium text-primary">{cur}</p>
                <p className="mt-2 text-[24px] leading-tight font-bold tracking-[-0.02em]">
                  {who}
                  <span className="block text-label-2">{city}</span>
                </p>
                <p className="mt-4 text-[15px] leading-relaxed text-label-2">{body}</p>
                <div className="mt-auto flex justify-end pt-8">
                  <Coin symbol={coin} size={56} tilt={-20 + i * 8} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ------------------------------------------------------- developers */}
        <section className="bg-black text-white">
          <div className="mx-auto grid max-w-[1120px] items-center gap-12 px-5 py-24 md:grid-cols-2 md:py-32">
            <div data-reveal>
              <p className="type-eyebrow text-primary">Developers</p>
              <h2 className="type-title mt-2">
                Checkout,
                <br />
                in one request.
              </h2>
              <p className="type-lead mt-5 max-w-[32ch] text-[#a1a1a6]">
                Create a checkout from your app. Show the account number for a naira transfer, or send the customer to pay with any token. Get a signed webhook when it&apos;s paid.
              </p>
              <Link href="/developers" className="focus-ring mt-6 inline-flex items-center text-[17px] text-[#ff8a52] hover:underline">
                Read the API docs <ChevronRight className="size-4" />
              </Link>
            </div>
            <pre data-reveal style={d(120)} className="overflow-x-auto rounded-[20px] bg-[#1c1c1e] p-6 font-mono text-[13px] leading-relaxed text-[#e5e5ea]">
              <code>
                <span className="text-[#8e8e93]">{"// POST /api/v1/checkouts\n"}</span>
                {"{\n  "}
                <span className="text-[#ff8a52]">&quot;amount&quot;</span>
                {": 15000,\n  "}
                <span className="text-[#ff8a52]">&quot;currency&quot;</span>
                {': "NGN",\n  '}
                <span className="text-[#ff8a52]">&quot;reference&quot;</span>
                {': "order_1042"\n}\n\n'}
                <span className="text-[#8e8e93]">{"// → 201\n"}</span>
                {'{ "id": "inv_7Hq2…", "status": "pending",\n  "url": "…/pay/inv_7Hq2…",\n  "payment_methods": ["solana_token", "bank_transfer"] }'}
              </code>
            </pre>
          </div>
        </section>

        {/* -------------------------------------------------------------- FAQ */}
        <section id="faq" className="scroll-mt-12 mx-auto w-full max-w-[820px] px-5 py-24 md:py-32">
          <h2 data-reveal className="type-title text-center">Questions? Answers.</h2>
          <div className="mt-12 border-t border-black/10">
            <Faq q="What do I need to start selling?">
              A Telegram account. Open Orca, pick your currency, then choose where money goes: your Solana wallet, a new wallet Orca makes for you, or (in Nigeria) your bank account.
            </Faq>
            <Faq q="Which tokens can customers pay with?">
              Any SPL token with enough liquidity: SOL, USDC, USDT, JUP, BONK, WIF, JTO and the long tail. Every token&apos;s pools are checked on CoinGecko before it&apos;s accepted.
            </Faq>
            <Faq q="How does the liquidity check work?">
              It reads the token&apos;s pool liquidity and 24h volume from CoinGecko, and Jupiter&apos;s price impact for the exact payment. A token needs at least $
              {config.MIN_LIQUIDITY_USD.toLocaleString()} of liquidity and {config.LIQUIDITY_MULTIPLE}× the payment. Price impact over {config.MAX_PRICE_IMPACT_PCT}% is refused.
            </Faq>
            <Faq q="Can customers pay by bank transfer?">
              Yes, for naira checkouts. They get an account number for that payment and pay from OPay, Moniepoint, GTBank or any bank app. PAJ Cash turns it into USDC and sends it to you.
            </Faq>
            <Faq q="How much do I receive?">
              Exactly the invoiced USDC. The swap is exact-output, so price movement is on the customer&apos;s side (up to 1% slippage, shown before they sign).
            </Faq>
            <Faq q="Does Orcinus hold my money?">
              No. The customer&apos;s wallet signs one transaction that swaps and pays you directly. Orcinus only builds the transaction and watches for it to land.
            </Faq>
          </div>
        </section>

        {/* -------------------------------------------------------------- CTA */}
        <section className="bg-apple-gray">
          <div className="mx-auto flex max-w-[980px] flex-col items-center px-5 py-24 text-center md:py-32">
            <div data-reveal="scale" className="flex items-end gap-3">
              <Coin symbol="SOL" size={56} tilt={-18} />
              <Coin symbol="₦" size={80} tilt={18} scrollTurn={-0.25} />
              <Coin symbol="USDC" size={56} tilt={18} />
            </div>
            <h2 data-reveal style={d(80)} className="type-title mt-10">
              Start selling with Orca.
            </h2>
            <p data-reveal style={d(160)} className="type-lead mt-4 max-w-[30ch] text-label-2">
              Setup takes a minute. No forms, and no Orcinus fees during the beta.
            </p>
            <div data-reveal style={d(240)} className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
              <a href={bot} className="focus-ring press inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-[17px] font-medium text-white hover:bg-[#e05a22]">
                Open Orca on Telegram
              </a>
              {demo && <DemoButton label="Try a live checkout ›" className="min-h-11 rounded-full px-0 text-[17px] font-normal text-link hover:bg-transparent hover:underline" />}
            </div>
          </div>
        </section>
      </main>

      {/* ------------------------------------------------------------ footer */}
      <footer className="bg-apple-gray text-[12px] text-label-2">
        <div className="mx-auto max-w-[1024px] px-5">
          <p className="border-t border-black/10 py-4 leading-relaxed">
            Orcinus never holds funds. Payments settle on Solana mainnet. Prices, fiat rates and liquidity:{" "}
            <a href="https://www.coingecko.com/en/api" className="underline" target="_blank" rel="noreferrer">
              Data by CoinGecko
            </a>
            . Swaps by Jupiter. Naira by PAJ Cash.
          </p>
          <div className="grid gap-8 border-t border-black/10 py-8 sm:grid-cols-2 md:grid-cols-4">
            <FooterCol title="Product" links={[["Orca on Telegram", bot], ["How it works", "#how"], ["Features", "#features"], ["Live rates", "#rates"]]} />
            <FooterCol title="Developers" links={[["API docs", "/developers"], ["GitHub", GITHUB], ["Solana Pay", "https://docs.solanapay.com"]]} />
            <FooterCol title="Powered by" links={[["CoinGecko API", "https://www.coingecko.com/en/api"], ["Jupiter", "https://jup.ag"], ["PAJ Cash", "https://paj.cash"]]} />
            <FooterCol title="Help" links={[["FAQ", "#faq"], ["Message Orca", bot]]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 py-5">
            <span className="inline-flex items-center gap-2">
              <LogoMark className="size-4" /> Orcinus. Built for Long Tail, a Solana hackathon by CoinGecko API × Superteam.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ---------------------------------------------------------------- parts */

function Tile({ children, className, reveal = 0, id }: { children: React.ReactNode; className?: string; reveal?: number; id?: string }) {
  return (
    <div id={id} data-reveal style={d(reveal)} className={cn("scroll-mt-16 rounded-[20px] p-8 md:p-10", className)}>
      {children}
    </div>
  );
}

function Stat({ big, label, className, reveal = 0 }: { big: string; label: string; className?: string; reveal?: number }) {
  return (
    <div data-reveal style={d(reveal)} className={cn("rounded-[20px] bg-white p-8 md:p-10", className)}>
      <p className="text-[clamp(3.5rem,7vw,5rem)] leading-none font-bold tracking-[-0.05em] text-primary">{big}</p>
      <p className="mt-4 text-[17px] leading-snug text-label-2">{label}</p>
    </div>
  );
}

function PayCard({ currency, amount, note, tone, className }: { currency: Currency; amount: string; note: string; tone: "orange" | "graphite"; className?: string }) {
  const orange = tone === "orange";
  return (
    <div className={cn("relative flex h-64 w-40 shrink-0 flex-col rounded-[18px] p-4 text-left md:h-80 md:w-52", orange ? "bg-primary" : "bg-[#2c2c2e]", className)}>
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
          <LogoMark className="size-4" color={orange ? "#ffffff" : "#f2652a"} /> Orcinus
        </span>
        <span className="text-[10px] text-white/70">
          {CURRENCIES[currency].flag} {currency}
        </span>
      </div>
      <div className="mt-4 flex flex-1 items-center justify-center rounded-[10px] bg-white p-3">
        <QrCode className="size-full text-black" strokeWidth={1.1} />
      </div>
      <p className="mt-3 font-mono text-lg font-semibold text-white">{amount}</p>
      <p className="text-[11px] text-white/70">{note} · any token</p>
    </div>
  );
}

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-[#a1a1a6]">{label}</dt>
      <dd className="flex items-center gap-1.5 font-mono">
        {value}
        {ok && <ShieldCheck className="size-3.5 text-[#30d158]" />}
      </dd>
    </div>
  );
}

/** Wireframe globe in solid strokes, with the seven currencies pinned and coins in orbit. */
function Globe() {
  const pins: [string, number, number][] = [
    ["NGN", 52, 58],
    ["GBP", 46, 30],
    ["EUR", 60, 35],
    ["CAD", 20, 30],
    ["PHP", 83, 52],
    ["MYR", 76, 65],
    ["AUD", 79, 80],
  ];
  return (
    <div className="relative mx-auto size-[260px] md:size-[340px]" aria-hidden="true">
      <svg viewBox="0 0 200 200" className="absolute inset-0 size-full text-white/25" fill="none" stroke="currentColor" strokeWidth="0.6">
        <circle cx="100" cy="100" r="98" className="text-white/50" stroke="currentColor" />
        {[20, 45, 70, 98].map((rx) => (
          <ellipse key={rx} cx="100" cy="100" rx={rx} ry="98" />
        ))}
        {[-66, -33, 0, 33, 66].map((y) => (
          <ellipse key={y} cx="100" cy={100 + y} rx={Math.sqrt(98 * 98 - y * y)} ry={Math.max(2, 14 - Math.abs(y) / 6)} />
        ))}
      </svg>
      {pins.map(([t, x, y]) => (
        <span key={t} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-black" style={{ left: `${x}%`, top: `${y}%` }}>
          {t}
        </span>
      ))}
      <span className="absolute top-1/2 left-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary">
        <LogoMark className="size-6" color="#ffffff" />
      </span>
      <div className="absolute inset-0 text-white">
        <CoinOrbit coins={["SOL", "JUP", "BONK", "USDC", "WIF", "RAY"]} radius={205} size={40} seconds={80} scrollFactor={0.1} reverse ring={false} />
      </div>
    </div>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-black/10">
      <summary className="focus-ring flex min-h-16 cursor-pointer list-none items-center gap-3 text-[19px] font-semibold tracking-[-0.012em]">
        <span className="flex-1">{q}</span>
        <Plus className="size-5 text-label-2 transition-transform duration-300 ease-[var(--spring)] group-open:rotate-45" />
      </summary>
      <p className="max-w-[60ch] pb-6 text-[17px] leading-relaxed text-label-2">{children}</p>
    </details>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="font-semibold text-label">{title}</p>
      <ul className="mt-2 space-y-2">
        {links.map(([label, href]) => (
          <li key={label}>
            <a href={href} className="hover:text-label hover:underline">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

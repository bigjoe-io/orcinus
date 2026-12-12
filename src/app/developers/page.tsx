import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { config } from "@/lib/config";

export const metadata: Metadata = {
  title: "Orcinus API: accept any Solana token or a naira bank transfer",
  description: "Create checkouts from your app. Customers pay with any liquid Solana token or a Nigerian bank transfer; you receive USDC.",
};

const BASE = `${config.PUBLIC_URL}/api/v1`;
const BOT = `https://t.me/${config.TELEGRAM_BOT_USERNAME || "OrcinusPayBot"}`;

const NAV: [string, string][] = [
  ["Quickstart", "quickstart"],
  ["Authentication", "auth"],
  ["Create a checkout", "create"],
  ["The checkout object", "object"],
  ["Naira bank transfer", "bank"],
  ["Paying with tokens", "tokens"],
  ["Webhooks", "webhooks"],
  ["All endpoints", "endpoints"],
  ["Errors", "errors"],
];

export default function Developers() {
  return (
    <div className="min-h-screen bg-white text-ink">
      <header className="sticky top-0 z-20 border-b border-[#ece6e0] bg-white">
        <div className="container-page flex h-14 items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="focus-ring rounded">
              <Logo />
            </Link>
            <span className="text-sm text-ink/40">/</span>
            <span className="text-sm font-medium">API</span>
          </div>
          <a href={BOT} className="focus-ring inline-flex min-h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-white">
            Get an API key
          </a>
        </div>
      </header>

      <div className="container-page grid gap-12 py-12 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 text-sm">
            {NAV.map(([label, id]) => (
              <li key={id}>
                <a href={`#${id}`} className="focus-ring block rounded px-2 py-1 text-ink/60 hover:bg-[#f6f2ee] hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main className="max-w-3xl min-w-0">
          <p className="text-xs font-medium tracking-widest text-ink/50 uppercase">Developer API · v1</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">Take payments in your app</h1>
          <p className="mt-4 text-lg text-ink/70">
            Create a checkout for an amount in naira, euros, pounds or four other currencies. Your customer pays with <b className="text-ink">any liquid Solana token</b>, or by{" "}
            <b className="text-ink">bank transfer in naira</b> from OPay, Moniepoint, GTBank or any Nigerian bank. You receive USDC, in your own wallet or paid out to your bank.
          </p>
          <dl className="mt-8 grid overflow-hidden rounded-lg border border-[#ece6e0] text-sm sm:grid-cols-3 sm:divide-x sm:divide-[#ece6e0]">
            <Fact k="Base URL" v={<code className="text-[13px] break-all">{BASE}</code>} />
            <Fact k="Format" v="JSON over HTTPS" />
            <Fact k="Network" v="Solana mainnet, real money" />
          </dl>

          <Section id="quickstart" title="Quickstart">
            <ol className="space-y-6">
              <Step n={1} title="Get a key">
                Open <a className="underline" href={BOT}>Orca on Telegram</a>, set where your money goes (a Solana wallet or a Nigerian bank account), then send <code>/api</code>. Orca replies with your API key and a
                webhook secret. Keep both on your server.
              </Step>
              <Step n={2} title="Create a checkout">
                <Code>{`curl ${BASE}/checkouts \\
  -H "Authorization: Bearer sk_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 15000,
    "currency": "NGN",
    "description": "Order #1042",
    "reference": "order_1042",
    "redirect_url": "https://yourshop.com/orders/1042"
  }'`}</Code>
              </Step>
              <Step n={3} title="Send the customer to pay">
                Redirect them to <code>url</code>, or show <code>qr_code_url</code> on a screen or receipt: their phone camera opens the checkout in the browser. They choose a token or bank transfer there. If you&apos;d
                rather keep them in your app, show the <a className="underline" href="#bank">bank account</a> yourself.
              </Step>
              <Step n={4} title="Get told when it's paid">
                We POST <code>checkout.paid</code> to your <a className="underline" href="#webhooks">webhook</a>. You can also poll <code>GET /checkouts/:id</code>.
              </Step>
            </ol>
          </Section>

          <Section id="auth" title="Authentication">
            <p>Send your secret key as a bearer token on every request that needs one:</p>
            <Code>{`Authorization: Bearer sk_live_...`}</Code>
            <p>
              Keys are shown once. Send <code>/api</code> to Orca and tap <i>Make a new key</i> to replace a lost or leaked one; the old key stops working at once. A key can create and read
              checkouts. It cannot move money: payments always go to the payout you set in Orca.
            </p>
            <p className="text-ink/60">Limit: 60 requests a minute per key.</p>
          </Section>

          <Section id="create" title="Create a checkout">
            <Endpoint method="POST" path="/checkouts" />
            <Params
              rows={[
                ["amount", "number", "Required. In the currency's main unit: 15000 is ₦15,000, 12.5 is €12.50."],
                ["currency", "string", "NGN, EUR, GBP, CAD, AUD, MYR or PHP. Defaults to the currency you chose in Orca."],
                ["description", "string", "Shown to the customer. Up to 120 characters."],
                ["reference", "string", "Your own id, such as an order number. Returned on every response and webhook."],
                ["metadata", "object", "Up to 20 string keys and values, returned as given."],
                ["redirect_url", "string", "After payment, the checkout shows a button back to this URL with ?checkout_id=…&status=paid."],
                ["expires_in_minutes", "integer", "5 to 1440. Default 30."],
              ]}
            />
            <p>
              The amount is converted to USDC at CoinGecko&apos;s live rate when you create the checkout. That USDC amount is what you receive for a token payment. If your payout is a Nigerian bank and
              the currency is NGN, the price uses the bank payout rate, so the full naira amount reaches your account.
            </p>
            <p>
              Returns <code>201</code> and a <a className="underline" href="#object">checkout object</a>.
            </p>
          </Section>

          <Section id="object" title="The checkout object">
            <Code>{`{
  "object": "checkout",
  "id": "inv_7Hq2mXc9KpR4",
  "status": "pending",            // pending | paid | expired | cancelled
  "amount": 15000,
  "currency": "NGN",
  "description": "Order #1042",
  "reference": "order_1042",
  "metadata": {},
  "usdc_amount": 10.96,           // what you receive for a token payment
  "exchange_rate": 1368.4,        // NGN per USDC
  "rate_source": "coingecko",
  "url": "${config.PUBLIC_URL}/pay/inv_7Hq2mXc9KpR4",
  "solana_pay_url": "solana:${encodeURIComponent(`${config.PUBLIC_URL}/api/pay/inv_7Hq2mXc9KpR4`)}",
  "qr_code_url": "${BASE}/checkouts/inv_7Hq2mXc9KpR4/qr",
  "payment_methods": ["solana_token", "bank_transfer"],
  "settlement": { "type": "wallet", "address": "HKxH…Rj5w7", "token": "USDC" },
  "bank_transfer": null,          // filled in once a bank account is requested
  "payment": null,                // filled in once paid
  "redirect_url": "https://yourshop.com/orders/1042",
  "created_at": "2026-12-11T12:04:00.000Z",
  "expires_at": "2026-12-11T12:34:00.000Z"
}`}</Code>
            <p>When it&apos;s paid:</p>
            <Code>{`"status": "paid",
"payment": {
  "method": "solana_token",       // or "bank_transfer"
  "signature": "5xT…",            // Solana transaction (null for bank transfers)
  "explorer_url": "https://solscan.io/tx/5xT…",
  "payer": "9Wz…",
  "token_mint": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  "token_symbol": "BONK",
  "amount_paid": 595838.2,
  "usdc_received": 10.96,
  "paid_at": "2026-12-11T12:05:12.000Z"
}`}</Code>
          </Section>

          <Section id="bank" title="Naira bank transfer">
            <p>
              For NGN checkouts, a customer can pay with a normal bank transfer. Our partner <a className="underline" href="https://paj.cash">PAJ Cash</a> gives an account number for that payment only, turns the naira
              into USDC and sends it to your payout.
            </p>
            <p>
              The bank partner needs each customer verified once, with their BVN or NIN and a code sent by WhatsApp to the phone on that record. The hosted checkout page does all of this for you. To do it
              inside your own app, start verification:
            </p>
            <Endpoint method="POST" path="/customers/verify" />
            <Code>{`// request
{ "id_type": "BVN", "id_number": "22212345678" }

// response
{
  "object": "customer_verification",
  "customer_id": "c_3f9a…",       // keep this for the customer's next payments
  "status": "otp_sent",           // or "verified" if they were verified before
  "session_id": "kyc_…",
  "masked_phone": "+234******5678"
}`}</Code>
            <p>
              Ask the customer for the code, then send it with <code>{`{ "otp": "123456", "customer_id": "c_…" }`}</code>. The status becomes <code>verified</code>. A status of <code>in_review</code> means
              PAJ staff are checking the ID; <code>declined</code> comes with a <code>message</code> saying why. Orcinus never stores the ID number.
            </p>
            <Endpoint method="POST" path="/customers/verify/:session_id/otp" />
            <p>Then request the account with <code>{`{ "customer_id": "c_…" }`}</code>:</p>
            <Endpoint method="POST" path="/checkouts/:id/bank-transfer" />
            <Code>{`"bank_transfer": {
  "account_number": "2151331466",
  "account_name": "JIT/Paj Inc.",
  "bank_name": "Nombank MFB",
  "amount": 15000,                // the customer must send exactly this
  "currency": "NGN",
  "usdc_amount": 9.92,            // what you receive, at the bank rate
  "status": "init"                // init → processing → completed (or error)
}`}</Code>
            <p>
              Calling it again returns the same account. Tell the customer to send the exact amount. <code>status</code> becomes <code>processing</code> when the transfer arrives, and the checkout becomes{" "}
              <code>paid</code> once the USDC is sent. A checkout with a transfer in progress doesn&apos;t expire.
            </p>
          </Section>

          <Section id="tokens" title="Paying with tokens">
            <p>
              On the checkout page the customer picks a token, or lets their wallet use the best one they hold. Each payment is a single Solana transaction that swaps the token through Jupiter and sends
              you exactly <code>usdc_amount</code> USDC. Orcinus never holds the money.
            </p>
            <p>
              Before the customer signs, the token is checked with CoinGecko&apos;s onchain data. A token is refused if its pools hold less than $5,000, or less than 50 times the payment, or if swapping it
              would move the price more than 3%. You can run the same check:
            </p>
            <Endpoint method="GET" path="/checkouts/:id/quote?token=BONK" note="No key needed" />
            <Code>{`{ "object": "quote", "token": { "symbol": "BONK", ... }, "amount": 595838.2,
  "max_amount": 601796.5, "price_impact_pct": 0.29, "liquidity_usd": 18400000,
  "accepted": true, "verdict": { "level": "ok", "reasons": ["Deep liquidity, low price impact"] } }`}</Code>
            <p>
              Building your own wallet flow? <code>solana_pay_url</code> is a standard{" "}
              <a className="underline" href="https://docs.solanapay.com/spec#specification-transaction-request">Solana Pay transaction request</a>. Add <code>?token=&lt;mint&gt;</code> to its inner link to fix the
              token.
            </p>
          </Section>

          <Section id="webhooks" title="Webhooks">
            <p>
              Set your URL with <code>/webhook https://yourapp.com/orcinus</code> in Orca, or <code>PATCH /account</code>. It must be public https. We send:
            </p>
            <Params
              rows={[
                ["checkout.paid", "event", "The customer paid. Fulfil the order."],
                ["checkout.expired", "event", "Nobody paid in time."],
                ["checkout.cancelled", "event", "You cancelled it, in Orca or with the API."],
              ]}
            />
            <Code>{`POST https://yourapp.com/orcinus
Orcinus-Signature: t=1797001630,v1=6f1c…
Content-Type: application/json

{ "id": "evt_…", "type": "checkout.paid", "created_at": "…", "data": { /* checkout */ } }`}</Code>
            <p>
              Check the signature before you trust the body. <code>v1</code> is the HMAC-SHA256 of <code>{"<t>.<raw body>"}</code> using your webhook secret. Reply with any 2xx status. We retry twice if
              your server fails. Treat the <code>id</code> as unique, so you never fulfil an order twice.
            </p>
            <Code>{`import crypto from "node:crypto";

export function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // older than 5 minutes
  const expected = crypto.createHmac("sha256", secret).update(\`\${t}.\${rawBody}\`).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(v1, "hex"), Buffer.from(expected, "hex"));
}`}</Code>
            <p>
              Test your endpoint with <code>POST /webhooks/test</code>. It sends a signed <code>checkout.test</code> event.
            </p>
          </Section>

          <Section id="endpoints" title="All endpoints">
            <div className="overflow-hidden rounded-lg border border-[#ece6e0] text-sm">
              {(
                [
                  ["POST", "/checkouts", "Create a checkout", true],
                  ["GET", "/checkouts?limit=20", "Your recent checkouts, newest first", true],
                  ["GET", "/checkouts/:id", "Get one, after checking for its payment", true],
                  ["POST", "/checkouts/:id/bank-transfer", "Account number for a naira transfer", true],
                  ["POST", "/customers/verify", "Start BVN/NIN check for bank transfer", true],
                  ["POST", "/customers/verify/:session/otp", "Confirm the WhatsApp code", true],
                  ["POST", "/customers/verify/:session/resend", "Send the code again", true],
                  ["GET", "/customers/:id", "Is this customer verified?", true],
                  ["POST", "/checkouts/:id/cancel", "Cancel a pending checkout", true],
                  ["GET", "/checkouts/:id/qr", "QR code (SVG) of the checkout page", false],
                  ["GET", "/checkouts/:id/quote?token=", "Price and liquidity check for a token", false],
                  ["GET", "/rates", "Live rates for 1 USDC, plus naira bank rates", false],
                  ["GET", "/account", "Your shop, payout and webhook", true],
                  ["PATCH", "/account", "Set webhook_url or name", true],
                  ["POST", "/webhooks/test", "Send a test event", true],
                ] as const
              ).map(([m, p, d, auth]) => (
                <div key={m + p} className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 border-b border-[#ece6e0] px-4 py-3 last:border-0 sm:grid-cols-[64px_minmax(0,1.1fr)_minmax(0,1fr)_56px]">
                  <span className="font-mono text-xs font-semibold text-primary">{m}</span>
                  <code className="text-[13px] break-all">{p}</code>
                  <span className="col-start-2 text-ink/60 sm:col-start-auto">{d}</span>
                  <span className="col-start-2 text-xs text-ink/40 sm:col-start-auto sm:text-right">{auth ? "key" : "public"}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section id="errors" title="Errors">
            <p>Errors return a 4xx or 5xx status and a body like this:</p>
            <Code>{`{ "error": { "type": "invalid_request", "message": "amount: Too small: expected number to be >0" } }`}</Code>
            <Params
              rows={[
                ["400 invalid_request", "", "Something in the request is missing or wrong. The message says what."],
                ["401 authentication_error", "", "Missing, wrong or replaced API key."],
                ["404 not_found", "", "No such checkout for this key."],
                ["403 customer_not_verified", "", "Bank transfer for a customer who hasn't finished verification."],
                ["409 invalid_state", "", "For example, cancelling a checkout that's already paid."],
                ["429 rate_limited", "", "Over 60 requests a minute."],
                ["502 bank_partner_error", "", "The bank partner didn't answer. Try again."],
              ]}
            />
          </Section>

          <p className="mt-16 border-t border-[#ece6e0] pt-6 text-sm text-ink/50">
            Questions? Message <a className="underline" href={BOT}>Orca</a>. Prices and liquidity: CoinGecko API. Swaps: Jupiter. Naira: PAJ Cash.
          </p>
        </main>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-16 scroll-mt-20 space-y-4 text-[15px] leading-relaxed text-ink/80 [&_code]:rounded [&_code]:bg-[#f6f2ee] [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px] [&_code]:text-ink [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-inherit">
      <h2 className="text-2xl font-semibold tracking-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-3">
      <span className="font-mono text-sm text-primary">0{n}</span>
      <div className="space-y-3">
        <p className="font-semibold text-ink">{title}</p>
        <div className="space-y-3">{children}</div>
      </div>
    </li>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-ink p-4 font-mono text-[12.5px] leading-relaxed text-[#e8e3dc]">
      <code>{children}</code>
    </pre>
  );
}

function Endpoint({ method, path, note }: { method: string; path: string; note?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 font-mono text-sm">
      <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-white">{method}</span>
      <span className="text-ink">{path}</span>
      {note && <span className="font-sans text-xs text-ink/50">{note}</span>}
    </p>
  );
}

function Params({ rows }: { rows: [string, string, string][] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#ece6e0]">
      {rows.map(([name, type, desc]) => (
        <div key={name} className="grid gap-1 border-b border-[#ece6e0] px-4 py-3 last:border-0 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4">
          <p>
            <span className="font-mono text-[13px] font-semibold text-ink">{name}</span> {type && <span className="text-xs text-ink/40">{type}</span>}
          </p>
          <p className="text-sm">{desc}</p>
        </div>
      ))}
    </div>
  );
}

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="border-b border-[#ece6e0] p-4 last:border-0 sm:border-0">
      <dt className="text-xs text-ink/50">{k}</dt>
      <dd className="mt-1 font-medium">{v}</dd>
    </div>
  );
}

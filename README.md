# Orcinus

**Price in your currency. Get paid in any token.**

Orcinus is a Solana Pay checkout that merchants run from Telegram. A merchant prices a sale in **NGN, EUR, GBP, CAD, AUD, MYR or PHP**. The customer pays with **whatever Solana token they hold** (SOL, BONK, JUP, USDT, any SPL token). In the same transaction the token is swapped, and the merchant receives the **exact USDC amount**. Nigerian merchants can have every payment **paid out to their bank in naira** automatically.

Before a customer can pay with a token, Orcinus checks it against **CoinGecko's onchain data**: pool liquidity, 24h volume, and the price impact of this exact payment. If a token is too thin to swap safely, it is refused before anyone signs.

Built for **Long Tail: A Solana Hackathon** (CoinGecko API × Superteam, 1–15 December 2026), Consumer track.

| | |
|---|---|
| Live app | **https://orcinus-pay.vercel.app** |
| Telegram bot | **[@OrcinusPayBot](https://t.me/OrcinusPayBot)** (Orca) |
| Developer API docs | https://orcinus-pay.vercel.app/developers |
| Demo video | _link added at submission_ |
| Repo | https://github.com/bigjoe-io/orcinus |

| Landing | Checkout (paying ₦500 with BONK) |
|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![Checkout with CoinGecko liquidity check](docs/screenshots/checkout.png) |
| **Liquidity check, from CoinGecko onchain data** | **Developer API** |
| ![Features](docs/screenshots/features.png) | ![Developer API docs](docs/screenshots/developers.png) |

---

## Try it

1. **Website demo:** open the site and press **Try a live checkout**. It creates a small real checkout for a demo café.
2. **As a merchant:** open **Orca** on Telegram and press **Start**. Pick a currency and where payments go, then type `15000 jollof rice`. The bot replies with a Solana Pay QR code.
3. **As a customer:** scan the QR code with Phantom, Solflare or Backpack, or open the checkout link in a browser. Pick a token (or let Orcinus pick the best one you hold), check the quote and the liquidity verdict, then approve.
4. Orca updates the charge to **PAID** and tells the merchant which token was used and how much USDC arrived.

## How CoinGecko data drives the product

| Where | CoinGecko endpoint | What it's used for |
|---|---|---|
| Pricing every charge | `/simple/price?ids=usd-coin&vs_currencies=ngn,eur,gbp,cad,aud,myr,php` | Converts the merchant's price into the USDC amount to settle |
| Landing page and `/rates` | same | Live USDC rate in all seven currencies |
| Quote on checkout | `/onchain/networks/solana/tokens/{mint}` | Token price, logo, total pool liquidity, 24h volume, market cap |
| Liquidity guard | `total_reserve_in_usd`, `volume_usd.h24` | Refuses tokens with too little liquidity for the payment size; warns on thin trading |
| Wallet holdings | `/onchain/networks/solana/tokens/multi/{mints}` | Values each token the customer holds and ranks which can cover the payment |
| "Best token in my wallet" | same | Picks the most liquid token that covers the amount |
| `/check BONK` in Orca | `/onchain/search/pools`, `/onchain/networks/solana/tokens/{mint}/pools` | Finds a token by ticker; shows its top pools and the largest charge it can safely cover |
| ExactIn fallback | onchain token price | Sizes the swap when no exact-output route exists |

## How Solana is used

* **Solana Pay transaction requests.** Each charge's QR code is a `solana:` link to `/api/pay/<invoice>`. The wallet POSTs its account and Orcinus returns one signed-by-nobody v0 transaction for the customer to sign.
* **One transaction per payment.** It creates the merchant's USDC account if needed, runs a Jupiter swap (any SPL token or SOL → USDC) that delivers straight to the merchant, and adds a memo `orcinus:<invoice>` so the payment can be matched onchain.
* **Payment detection from the chain.** Orcinus reads the merchant's USDC account and finds the transaction with the invoice memo. Nothing is trusted from the client.
* **Wallets.** Phantom, Solflare and Backpack by QR code, deep link, or the browser extension on the checkout page. The checkout reads the connected wallet's token balances to pick the best token to pay with.
* **Settlement in USDC (SPL)**, to the merchant's own wallet, or to a PAJ Cash Solana deposit address that pays the merchant's Nigerian bank in naira.

## How a payment works

```
Merchant (Telegram)      Orcinus                     Customer wallet          Solana
  "15000 rice"  ───────▶ price: ₦15,000 ÷ CoinGecko rate = 10.96 USDC
                ◀─────── Solana Pay QR (transaction request)
                                                    scan ──▶ POST {account}
                         check token (CoinGecko liquidity + Jupiter impact)
                         build ONE transaction:
                           create merchant USDC account (if needed)
                           Jupiter exact-out swap: token → 10.96 USDC
                             delivered to the merchant's USDC account
                           memo "orcinus:<invoice>"
                                                    ◀── sign & send ───────▶ confirmed
                         watcher sees the memo + USDC in the merchant account
  "✅ PAID" ◀─────────── (or: USDC → PAJ deposit address → naira in the bank)
```

* **Non-custodial:** funds go straight from the customer to the merchant (or to the merchant's bank deposit address). Orcinus never holds them.
* **Exact settlement:** Jupiter `ExactOut` swaps. The merchant gets exactly the invoiced USDC, and the customer sees the most they can pay (1% slippage). If a token has no exact-out route, Orcinus falls back to an `ExactIn` swap sized from CoinGecko's price, whose worst-case output still covers the invoice.
* **Bank payouts (Nigeria):** the merchant links a bank account in the bot, and PAJ Cash confirms the account name with the bank. PAJ returns a permanent Solana deposit address for that account, and every checkout settles there. Charges are priced at PAJ's payout rate, so the full naira amount reaches the bank.

## Pay by naira bank transfer

For NGN charges a customer with no crypto can pay by ordinary bank transfer. PAJ Cash gives an account number for that one payment, buys USDC with the naira and sends it to the merchant. PAJ requires each customer to verify once (BVN or NIN plus a WhatsApp code). The checkout does this inline and remembers the customer afterwards. Orcinus never stores the ID number; it keeps only an HMAC of it as the PAJ customer id.

## Developer API

Shops can take the same payments from their own app: `POST /api/v1/checkouts` with an `sk_live_` key from `/api` in the bot returns a hosted checkout URL and QR code. Webhooks (`checkout.paid`, `checkout.expired`, …) are signed with HMAC-SHA256. Full docs: [/developers](https://orcinus-pay.vercel.app/developers).

## Orca, the Telegram bot

| Command | What it does |
|---|---|
| `/start` | Pick a currency, then where payments go: your wallet, a new wallet, or your Nigerian bank |
| `15000 rice` or `/charge 15000 rice` | Creates a charge and replies with the QR code, the checkout link and a live status |
| `/check BONK` | Price, liquidity, 24h volume, top pools, and the biggest charge the token can cover |
| `/sales` | Recent charges, and what each customer paid with |
| `/rates` | Live USDC rates in all seven currencies, plus the bank payout rate |
| `/wallet` | Where your money goes, and your USDC balance |
| `/name`, `/settings` | Shop name, currency, payouts |
| `/api`, `/webhook <url>` | API key for the developer API, and where to send webhooks |

## Run it

```bash
cp .env.example .env.local   # add your CoinGecko key and Telegram bot token
npm install
npm run dev                  # http://localhost:3000. The bot polls Telegram from the same process.
```

You need a [CoinGecko API key](https://www.coingecko.com/en/api) (a free Demo key works with `COINGECKO_PLAN=demo`) and a bot token from [@BotFather](https://t.me/BotFather). PAJ Cash is optional; without `PAJ_API_KEY` the naira features are hidden.

**Long-running server:** `npm run build && npm start`. The payment watcher and the bot (polling) run inside the server. Mount a persistent disk at `DATA_DIR`.

**Vercel (how the live app runs):** set `ORCINUS_RUNTIME=off`, `TELEGRAM_MODE=webhook`, a `TELEGRAM_WEBHOOK_SECRET`, and connect an Upstash Redis store (`KV_REST_API_URL`, `KV_REST_API_TOKEN`). Point the bot at `PUBLIC_URL/api/telegram` with `setWebhook`. Payments are detected whenever the checkout or API polls a charge; optionally call `/api/cron/sweep` with `CRON_SECRET` from a scheduler.

Set `PUBLIC_URL` to the https URL; Solana Pay wallets fetch `PUBLIC_URL/api/pay/<invoice>`.

## Code map

| Path | What |
|---|---|
| `src/lib/coingecko.ts` | CoinGecko client: fiat rates, onchain token data, pools, search (cached) |
| `src/lib/payments.ts` | Invoices, quotes, the liquidity guard, auto-pick, transaction building, payment detection |
| `src/lib/jupiter.ts` | Jupiter quotes (ExactOut, with an ExactIn fallback) and swap instructions |
| `src/lib/solana.ts` | Builds the v0 transaction (swap + merchant account + memo), reads balances |
| `src/lib/bot.ts` | The Telegram merchant bot |
| `src/lib/paj.ts` | PAJ Cash v2: banks, bank account check, payout rate, deposit address |
| `src/lib/runtime.ts` | Payment watcher and Telegram polling, started from `src/instrumentation.ts` |
| `src/app/api/pay/[id]` | Solana Pay transaction request endpoint |
| `src/app/pay/[id]` | Customer checkout page |
| `src/lib/kyc.ts` | One-time BVN/NIN check with PAJ for bank-transfer customers |
| `src/lib/api.ts`, `src/lib/webhooks.ts`, `src/app/api/v1` | Developer API, keys, signed webhooks |

## Built during the hackathon

Orcinus is new. The repo's first commit is 11 December 2026, and everything here was built during the hackathon: the checkout, the CoinGecko liquidity guard, the Orca bot, naira payouts and pay-ins, the developer API and the website. The only code carried over is the small PAJ Cash API client from Paya (below).

## Credits

Prices, fiat rates and liquidity: **Data by [CoinGecko](https://www.coingecko.com/en/api)**. Swaps: [Jupiter](https://jup.ag). Payments: [Solana Pay](https://solanapay.com). Naira payouts: [PAJ Cash](https://paj.cash). The PAJ client and the visual style come from [Paya](https://github.com/bigjoe-io/paya), the same team's NEAR off-ramp.

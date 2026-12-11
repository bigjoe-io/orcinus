import "server-only";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import QRCode from "qrcode";
import { fiatPerUsdc, searchToken, tokenMarket, tokenPools } from "./coingecko";
import { config, pajEnabled } from "./config";
import { CURRENCIES, CURRENCY_CODES, formatCompactUsd, formatFiat, formatToken, isCurrency, type Currency } from "./currencies";
import { paj, PajError } from "./paj";
import { checkoutUrl, createInvoice, detectPayment, explorerTx } from "./payments";
import { isSolanaAddress, usdcBalance } from "./solana";
import { store, type Invoice, type Merchant } from "./store";
import { answer, edit, editCaption, esc, send, sendPhoto, type Keyboard, type TgUpdate } from "./telegram";
import { isBase58Address, WSOL_MINT } from "./tokens";
import { ApiError, checkWebhookUrl, issueKey } from "./api";
import { invoiceChanged } from "./events";

/**
 * The merchant side of Orcinus lives in Telegram:
 *   /start   pick a currency and where money goes (wallet, new wallet, or Nigerian bank)
 *   /charge  "/charge 15000 jollof" → Solana Pay QR the customer pays with any token
 *   /check   is this token liquid enough to accept? (CoinGecko pools)
 *   /sales /rates /wallet /settings
 */

const https = config.PUBLIC_URL.startsWith("https://");
const urlButton = (text: string, url: string) => (https ? [{ text, url }] : []);

const MAIN_MENU: Keyboard = [
  [{ text: "➕ New charge", callback_data: "menu:charge" }],
  [
    { text: "📒 Sales", callback_data: "menu:sales" },
    { text: "💱 Rates", callback_data: "menu:rates" },
  ],
  [
    { text: "👛 Payouts", callback_data: "menu:wallet" },
    { text: "⚙️ Settings", callback_data: "menu:settings" },
  ],
];

const currencyKeyboard = (): Keyboard => {
  const btns = CURRENCY_CODES.map((c) => ({ text: `${CURRENCIES[c].flag} ${c}`, callback_data: `cur:${c}` }));
  return [btns.slice(0, 4), btns.slice(4)];
};

const payoutKeyboard = (m: Merchant): Keyboard => [
  [{ text: "Use my Solana wallet", callback_data: "payout:wallet" }],
  [{ text: "Create a new wallet for me", callback_data: "payout:create" }],
  ...(pajEnabled() && m.currency === "NGN" ? [[{ text: "🇳🇬 Cash out to my Nigerian bank", callback_data: "payout:bank" }]] : []),
];

async function getOrCreateMerchant(from: { id: number; first_name?: string; username?: string }, chatId: number): Promise<Merchant> {
  const existing = await store.merchant(String(from.id));
  if (existing) {
    if (existing.chatId !== chatId) return await store.saveMerchant({ ...existing, chatId });
    return existing;
  }
  return await store.saveMerchant({
    id: String(from.id),
    chatId,
    name: from.first_name || from.username || "Merchant",
    currency: "NGN",
    settle: null,
    createdAt: Date.now(),
  });
}

const settleLine = (m: Merchant) =>
  !m.settle
    ? "not set"
    : m.settle.type === "bank"
      ? `${esc(m.settle.accountName)} · ${esc(m.settle.bankName)} ••${m.settle.accountLast4} (naira, automatic)`
      : `<code>${m.settle.address}</code> (USDC)`;

/* ------------------------------------------------------------- screens */

async function welcome(m: Merchant) {
  const chat = m.chatId!;
  if (!m.settle) {
    await send(
      chat,
      `Hi, I'm <b>Orca</b> 🐋, the Orcinus checkout bot.\n\nCharge in your own currency. Customers pay with <b>any Solana token</b> they hold (SOL, BONK, JUP, USDT…). You get <b>USDC</b>, or naira straight in your bank.\n\nLive prices and liquidity checks come from CoinGecko.\n\n<b>Step 1 of 2:</b> which currency do you price in?`,
      currencyKeyboard(),
    );
    return;
  }
  await send(
    chat,
    `<b>${esc(m.name)}</b> on Orcinus\nPricing in ${CURRENCIES[m.currency].flag} ${m.currency} · Payouts: ${settleLine(m)}\n\nType an amount (e.g. <code>15000 jollof rice</code>) or tap <b>New charge</b>.`,
    MAIN_MENU,
  );
}

async function askPayout(m: Merchant) {
  await send(
    m.chatId!,
    `<b>Step 2 of 2:</b> where should payments go?\n\n• <b>Your wallet</b>: USDC lands in a Solana wallet you control.\n• <b>New wallet</b>: Orcinus makes one and gives you the key (keep it safe).${
      pajEnabled() && m.currency === "NGN" ? "\n• <b>Nigerian bank</b>: every payment is paid out to your account in naira, automatically." : ""
    }`,
    payoutKeyboard(m),
  );
}

async function rates(m: Merchant) {
  const r = await fiatPerUsdc();
  const lines = CURRENCY_CODES.map((c) => `${CURRENCIES[c].flag} 1 USDC = ${formatFiat(r[c], c)}${c === m.currency ? "  ← you" : ""}`);
  let bank = "";
  if (pajEnabled()) {
    const s = await paj.sellRate("NGN").catch(() => null);
    if (s) bank = `\n\n🏦 Bank cash-out rate: 1 USDC = ₦${s.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  await send(m.chatId!, `<b>Live rates</b> (CoinGecko)\n\n${lines.join("\n")}${bank}`, [[{ text: "➕ New charge", callback_data: "menu:charge" }]]);
}

async function sales(m: Merchant) {
  const list = await store.invoicesFor(m.id, 10);
  if (!list.length) return send(m.chatId!, "No charges yet. Type an amount to create one.", MAIN_MENU);
  const icon = { paid: "✅", pending: "⏳", expired: "⌛", cancelled: "✖️" } as const;
  const lines = list.map((i) => {
    const how = i.paid?.symbol ? ` · ${formatToken(i.paid.amountIn ?? 0)} ${esc(i.paid.symbol)}` : "";
    return `${icon[i.status]} ${formatFiat(i.fiat, i.currency)}${i.note ? ` · ${esc(i.note)}` : ""}${how}`;
  });
  const paid = list.filter((i) => i.status === "paid");
  const totalUsdc = paid.reduce((s, i) => s + (i.paid?.usdcReceived ?? i.usdc), 0);
  return send(m.chatId!, `<b>Recent charges</b>\n\n${lines.join("\n")}\n\nPaid: ${paid.length} · ${totalUsdc.toFixed(2)} USDC`, MAIN_MENU);
}

async function wallet(m: Merchant) {
  if (!m.settle) return askPayout(m);
  let extra = "";
  if (m.settle.type === "wallet") {
    const bal = await usdcBalance(m.settle.address).catch(() => null);
    if (bal !== null) extra = `\nBalance: <b>${bal.toFixed(2)} USDC</b>`;
  } else {
    extra = "\nEvery payment is converted to naira and sent to this account automatically.";
  }
  await send(m.chatId!, `<b>Payouts</b>\n${settleLine(m)}${extra}`, [
    [{ text: "Change payout", callback_data: "menu:payout" }],
    ...(m.settle.type === "wallet" ? [urlButton("View on Solscan", `https://solscan.io/account/${m.settle.address}`)].filter((r) => r.length) : []),
  ]);
}

async function settings(m: Merchant) {
  await send(m.chatId!, `<b>Settings</b>\nName: ${esc(m.name)}\nCurrency: ${CURRENCIES[m.currency].flag} ${m.currency}\nPayouts: ${settleLine(m)}\n\nRename your shop with <code>/name Mama's Kitchen</code>.`, [
    [{ text: "Change currency", callback_data: "menu:currency" }],
    [{ text: "Change payout", callback_data: "menu:payout" }],
  ]);
}

/* ------------------------------------------------------------- charges */

/** "15000", "15,000", "15k", "12.50 coffee" → amount + note. */
export function parseCharge(text: string): { amount: number; note: string | null } | null {
  const m = text.trim().match(/^[^\d]{0,3}\s*([\d,]+(?:\.\d+)?)\s*(k|m)?\b\s*(.*)$/i);
  if (!m) return null;
  let amount = Number(m[1].replace(/,/g, ""));
  if (m[2]?.toLowerCase() === "k") amount *= 1_000;
  if (m[2]?.toLowerCase() === "m") amount *= 1_000_000;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, note: m[3]?.trim() || null };
}

const invoiceCaption = (i: Invoice) => {
  const head = `<b>${formatFiat(i.fiat, i.currency)}</b>${i.note ? ` · ${esc(i.note)}` : ""}`;
  const usdc = `= <b>${i.usdc.toFixed(2)} USDC</b> (1 USDC = ${formatFiat(i.rate, i.currency)}, ${i.rateSource === "paj" ? "bank rate" : "CoinGecko"})`;
  if (i.status === "paid" && i.paid) {
    const how =
      i.paid.method === "bank"
        ? `Customer paid ${formatFiat(i.paid.amountIn ?? i.fiat, "NGN")} by bank transfer\n`
        : i.paid.symbol && i.paid.amountIn
          ? `Customer paid ${formatToken(i.paid.amountIn)} ${esc(i.paid.symbol)}\n`
          : "";
    const where = i.settleType === "bank" ? "→ on its way to your bank in naira" : "→ in your wallet";
    return `✅ <b>PAID</b> ${head}\n${how}${i.paid.usdcReceived.toFixed(2)} USDC received ${where}${i.paid.signature.startsWith("paj:") ? "" : `\n<a href="${explorerTx(i.paid.signature)}">View transaction</a>`}`;
  }
  if (i.status === "expired") return `⌛ <b>Expired</b> ${head}\nCreate a new charge if the customer still wants to pay.`;
  if (i.status === "cancelled") return `✖️ <b>Cancelled</b> ${head}`;
  const mins = Math.max(0, Math.round((i.expiresAt - Date.now()) / 60_000));
  const bankLine = i.currency === "NGN" && pajEnabled() ? " or by <b>bank transfer</b> in naira" : "";
  const inFlight = i.bank?.status === "PROCESSING" ? "\n\n🏦 Bank transfer received, converting to USDC…" : "";
  return `${head}\n${usdc}\n\nThe customer scans this with their phone camera and pays with <b>any Solana token</b>${bankLine}. You receive USDC${i.settleType === "bank" ? " → naira in your bank" : ""}.${inFlight}\n${https ? "" : `\nCheckout: ${checkoutUrl(i.id)}\n`}\n⏳ Expires in ${mins} min`;
};

const invoiceKeyboard = (i: Invoice): Keyboard =>
  i.status === "pending"
    ? [
        urlButton("Open checkout page", checkoutUrl(i.id)),
        [
          { text: "Check payment", callback_data: `inv:check:${i.id}` },
          { text: "✖️ Cancel", callback_data: `inv:cancel:${i.id}` },
        ],
      ].filter((r) => r.length)
    : [[{ text: "➕ New charge", callback_data: "menu:charge" }]];

async function charge(m: Merchant, amount: number, note: string | null) {
  if (!m.settle) return askPayout(m);
  let inv: Invoice;
  try {
    inv = await createInvoice(m, amount, note);
  } catch (e) {
    return send(m.chatId!, `Couldn't create that charge: ${esc((e as Error).message)}`);
  }
  const png = await QRCode.toBuffer(checkoutUrl(inv.id), { width: 640, margin: 2, errorCorrectionLevel: "M" });
  const msg = await sendPhoto(m.chatId!, png, invoiceCaption(inv), invoiceKeyboard(inv));
  await store.updateInvoice(inv.id, { telegramMessageId: msg.message_id });
}

/** Updates the invoice's Telegram message and pings the merchant. Called by the watcher. */
export async function announceInvoice(i: Invoice, ping: boolean) {
  const m = await store.merchant(i.merchantId);
  if (!m?.chatId || !config.TELEGRAM_BOT_TOKEN) return;
  if (i.telegramMessageId) await editCaption(m.chatId, i.telegramMessageId, invoiceCaption(i), invoiceKeyboard(i));
  if (ping && i.status === "paid" && i.paid) {
    const how =
      i.paid.method === "bank" ? " by bank transfer" : i.paid.symbol && i.paid.amountIn ? ` with ${formatToken(i.paid.amountIn)} ${esc(i.paid.symbol)}` : "";
    await send(
      m.chatId,
      `💸 <b>${formatFiat(i.fiat, i.currency)} received</b>${i.note ? ` for ${esc(i.note)}` : ""}\nPaid${how} → ${i.paid.usdcReceived.toFixed(2)} USDC${i.settleType === "bank" ? ", paying out to your bank now" : ""}.`,
    );
  }
}

/* --------------------------------------------------------- token check */

async function checkToken(m: Merchant, query: string) {
  let mint = query.trim();
  if (query.trim().toUpperCase() === "SOL") mint = WSOL_MINT;
  else if (!isBase58Address(mint)) {
    const found = await searchToken(query.trim()).catch(() => []);
    if (!found.length) return send(m.chatId!, `CoinGecko doesn't list a Solana token called "${esc(query)}". Paste its mint address instead.`);
    mint = found[0].mint;
  }
  const [t, pools] = await Promise.all([tokenMarket(mint), tokenPools(mint).catch(() => [])]);
  if (!t) return send(m.chatId!, "CoinGecko has no market data for that token, so Orcinus won't accept it.");
  const maxUsd = t.liquidityUsd >= config.MIN_LIQUIDITY_USD ? t.liquidityUsd / config.LIQUIDITY_MULTIPLE : 0;
  const fx = (await fiatPerUsdc())[m.currency];
  const verdict =
    maxUsd > 0
      ? `✅ Accepts payments up to about <b>${formatFiat(Math.floor(maxUsd * fx), m.currency)}</b> (${formatCompactUsd(maxUsd)}) per charge`
      : `🚫 Too little liquidity: Orcinus won't accept it`;
  const poolLines = pools
    .slice(0, 3)
    .map((p) => `• ${esc(p.name)} on ${esc(p.dex)}: ${formatCompactUsd(p.liquidityUsd)} liquidity, ${formatCompactUsd(p.volume24hUsd)} 24h volume`)
    .join("\n");
  await send(
    m.chatId!,
    `<b>${esc(t.name)} (${esc(t.symbol)})</b>\n<code>${mint}</code>\n\nPrice: $${t.priceUsd?.toPrecision(4) ?? "?"}\nLiquidity: ${formatCompactUsd(t.liquidityUsd)}\n24h volume: ${formatCompactUsd(t.volume24hUsd)}${
      t.marketCapUsd ? `\nMarket cap: ${formatCompactUsd(t.marketCapUsd)}` : ""
    }\n\n${poolLines ? `<b>Top pools</b>\n${poolLines}\n\n` : ""}${verdict}\n\n<i>Data by CoinGecko</i>`,
  );
}

/* ---------------------------------------------------------- developers */

async function apiKey(m: Merchant, rotate = false) {
  if (!m.settle) return askPayout(m);
  const docs = `${config.PUBLIC_URL}/developers`;
  if (m.api && !rotate) {
    return send(
      m.chatId!,
      `<b>Developer API</b>\n\nKey: <code>sk_live_…${m.api.keyHint}</code> (shown once when it was made)\nWebhook: ${m.api.webhookUrl ? `<code>${esc(m.api.webhookUrl)}</code>` : "not set, use /webhook"}\nWebhook secret:\n<tg-spoiler><code>${m.api.webhookSecret}</code></tg-spoiler>\n\nDocs: ${docs}`,
      [[{ text: "Make a new key (old one stops working)", callback_data: "api:new" }]],
    );
  }
  const { key, merchant } = await issueKey(m);
  return send(
    m.chatId!,
    `<b>Your API key</b> (tap to reveal, copy it now: it won't be shown again)\n<tg-spoiler><code>${key}</code></tg-spoiler>\n\nWebhook secret, for checking signatures:\n<tg-spoiler><code>${merchant.api!.webhookSecret}</code></tg-spoiler>\n\nCheckouts you create pay into ${merchant.settle!.type === "bank" ? "your bank account" : "your wallet"}, the same as charges made here.\n\nNext: <code>/webhook https://yourapp.com/orcinus</code>\nDocs: ${docs}\n\nKeep the key on your server. Anyone with it can create checkouts for you (they can't move your money).`,
  );
}

/* ---------------------------------------------------------- dispatcher */

const HELP = `<b>Orca commands</b>
<code>15000 jollof rice</code>: charge ₦15,000 (just type an amount)
/charge 25 coffee: same thing
/check BONK: can I accept this token? (liquidity from CoinGecko)
/sales: recent charges
/rates: live rates for USDC
/wallet: where your money goes
/name Mama's Kitchen: rename your shop
/settings: currency and payouts
/api: API key for developers
/webhook https://…: where we POST payment events`;

export async function handleUpdate(u: TgUpdate) {
  if (u.callback_query) return onCallback(u.callback_query);
  const msg = u.message;
  if (!msg?.text || !msg.from || msg.chat.type !== "private") return;
  const chatId = msg.chat.id;
  const m = await getOrCreateMerchant(msg.from, chatId);
  const text = msg.text.trim();
  const [cmd, ...rest] = text.split(/\s+/);
  const arg = rest.join(" ");

  try {
    if (cmd.startsWith("/")) await store.setConversation(chatId, null);
    switch (cmd.toLowerCase().replace(/@\w+$/, "")) {
      case "/start":
      case "/menu":
        return welcome(m);
      case "/help":
        return send(chatId, HELP, MAIN_MENU);
      case "/rates":
        return rates(m);
      case "/sales":
        return sales(m);
      case "/wallet":
      case "/payouts":
        return wallet(m);
      case "/settings":
        return settings(m);
      case "/name":
        if (!arg) return send(chatId, "Send it like this: <code>/name Mama's Kitchen</code>");
        await store.saveMerchant({ ...m, name: arg.slice(0, 40) });
        return send(chatId, `Done. Customers will see <b>${esc(arg.slice(0, 40))}</b> on checkout.`, MAIN_MENU);
      case "/api":
      case "/apikey":
        return apiKey(m);
      case "/webhook": {
        if (!m.api) return send(chatId, "Run /api first to get an API key.");
        if (!arg) return send(chatId, `Webhook: ${m.api.webhookUrl ? `<code>${esc(m.api.webhookUrl)}</code>` : "not set"}\n\nSet it like this: <code>/webhook https://yourapp.com/orcinus</code>\nTurn it off: <code>/webhook off</code>`);
        let url: string | null = null;
        if (arg.toLowerCase() !== "off") {
          try {
            url = checkWebhookUrl(arg);
          } catch (e) {
            return send(chatId, esc(e instanceof ApiError ? e.message : "That URL isn't valid."));
          }
        }
        await store.saveMerchant({ ...m, api: { ...m.api, webhookUrl: url } });
        return send(chatId, url ? `Done. We'll POST <code>checkout.paid</code>, <code>checkout.expired</code> and <code>checkout.cancelled</code> events to\n<code>${esc(url)}</code>` : "Webhooks are off.");
      }
      case "/check":
        if (!arg) {
          await store.setConversation(chatId, { step: "await_check" });
          return send(chatId, "Which token? Send a ticker (BONK) or a mint address.");
        }
        return checkToken(m, arg);
      case "/charge": {
        const c = parseCharge(arg);
        if (!c) {
          await store.setConversation(chatId, { step: "await_amount" });
          return send(chatId, `How much? e.g. <code>${m.currency === "NGN" ? "15000" : "12.50"} coffee</code>`);
        }
        return charge(m, c.amount, c.note);
      }
    }

    const conv = await store.conversation(chatId);
    if (conv?.step === "await_address") {
      if (!isSolanaAddress(text)) return send(chatId, "That doesn't look like a Solana address. Paste it again (it's 32–44 letters and numbers).");
      await store.setConversation(chatId, null);
      const updated = await store.saveMerchant({ ...m, settle: { type: "wallet", address: text } });
      await send(chatId, `✅ Payments will land in <code>${text}</code> as USDC.`);
      return welcome(updated);
    }
    if (conv?.step === "await_bank_name") {
      const banks = await paj.searchBanks(text);
      if (!banks.length) return send(chatId, "No bank matches that. Try a shorter name, e.g. <code>GTBank</code>, <code>Opay</code>, <code>Access</code>.");
      return send(
        chatId,
        "Pick your bank:",
        banks.map((b) => [{ text: b.name, callback_data: `bank:${b.code}` }]),
      );
    }
    if (conv?.step === "await_account_number") {
      const acct = text.replace(/\D/g, "");
      if (acct.length !== 10) return send(chatId, "Nigerian account numbers have 10 digits. Send it again.");
      await send(chatId, "Checking with your bank…");
      try {
        const r = await paj.registerBank(conv.data!.bankCode, acct);
        await store.setConversation(chatId, { step: "confirm_bank", data: { ...conv.data!, accountName: r.accountName, address: r.address, last4: acct.slice(-4) } });
        return send(chatId, `Is this you?\n\n<b>${esc(r.accountName)}</b>\n${esc(conv.data!.bankName)} · ${acct}`, [
          [{ text: "✅ Yes, pay into this account", callback_data: "bankok" }],
          [{ text: "✏️ No, change it", callback_data: "payout:bank" }],
        ]);
      } catch (e) {
        return send(chatId, `The bank couldn't confirm that account: ${esc((e as Error).message)}. Check the number and send it again.`);
      }
    }
    if (conv?.step === "await_check") {
      await store.setConversation(chatId, null);
      return checkToken(m, text);
    }

    const c = parseCharge(text);
    if (c) {
      await store.setConversation(chatId, null);
      return charge(m, c.amount, c.note);
    }
    return send(chatId, `Type an amount to charge, e.g. <code>${m.currency === "NGN" ? "15000 jollof rice" : "12.50 coffee"}</code>, or /help.`, MAIN_MENU);
  } catch (e) {
    console.error("[bot]", e);
    return send(chatId, `Something went wrong: ${esc((e as Error).message)}`);
  }
}

async function onCallback(q: NonNullable<TgUpdate["callback_query"]>) {
  const chatId = q.message?.chat.id;
  if (!chatId) return answer(q.id);
  const m = await getOrCreateMerchant(q.from, chatId);
  const data = q.data ?? "";
  try {
    if (data.startsWith("cur:")) {
      const c = data.slice(4);
      if (!isCurrency(c)) return answer(q.id);
      // A bank payout only works for naira.
      const settle = m.settle?.type === "bank" && c !== "NGN" ? null : m.settle;
      const updated = await store.saveMerchant({ ...m, currency: c as Currency, settle });
      await answer(q.id, `Pricing in ${c}`);
      if (q.message) await edit(chatId, q.message.message_id, `Pricing in ${CURRENCIES[c].flag} <b>${CURRENCIES[c].name}</b>.`);
      return updated.settle ? welcome(updated) : askPayout(updated);
    }
    if (data === "payout:wallet") {
      await store.setConversation(chatId, { step: "await_address" });
      await answer(q.id);
      return send(chatId, "Paste your Solana wallet address (from Phantom, Solflare, Backpack…).");
    }
    if (data === "payout:create") {
      await answer(q.id);
      const kp = Keypair.generate();
      const address = kp.publicKey.toBase58();
      const updated = await store.saveMerchant({ ...m, settle: { type: "wallet", address, created: true } });
      await send(
        chatId,
        `🔑 <b>Your new wallet</b>\n\nAddress:\n<code>${address}</code>\n\nPrivate key (tap to reveal, then copy it somewhere safe):\n<tg-spoiler><code>${bs58.encode(kp.secretKey)}</code></tg-spoiler>\n\nImport it in Phantom or Solflare (<i>Add wallet → Import private key</i>) to spend your USDC. <b>Orcinus doesn't keep this key</b>: if you lose it, nobody can recover the money. Delete this message once it's saved.`,
      );
      return welcome(updated);
    }
    if (data === "payout:bank") {
      if (!pajEnabled()) return answer(q.id, "Bank cash-out isn't available yet");
      await store.setConversation(chatId, { step: "await_bank_name" });
      await answer(q.id);
      return send(chatId, "Which bank? Type its name (e.g. <code>GTBank</code>, <code>Opay</code>, <code>Kuda</code>).");
    }
    if (data.startsWith("bank:")) {
      const code = data.slice(5);
      const bank = (await paj.banks()).find((b) => b.code === code);
      if (!bank) return answer(q.id, "Unknown bank");
      await store.setConversation(chatId, { step: "await_account_number", data: { bankCode: code, bankName: bank.name } });
      await answer(q.id, bank.name);
      return send(chatId, `<b>${esc(bank.name)}</b>: send your 10-digit account number.`);
    }
    if (data === "bankok") {
      const conv = await store.conversation(chatId);
      if (conv?.step !== "confirm_bank" || !conv.data) return answer(q.id, "Start again with /settings");
      const d = conv.data;
      await store.setConversation(chatId, null);
      const updated = await store.saveMerchant({
        ...m,
        currency: "NGN",
        settle: { type: "bank", address: d.address, bankName: d.bankName, bankCode: d.bankCode, accountName: d.accountName, accountLast4: d.last4 },
      });
      await answer(q.id, "Bank linked");
      await send(chatId, `✅ Linked. Every payment will be paid to <b>${esc(d.accountName)}</b> (${esc(d.bankName)} ••${d.last4}) in naira, automatically.`);
      return welcome(updated);
    }
    if (data === "api:new") {
      await answer(q.id);
      return apiKey(m, true);
    }
    if (data.startsWith("inv:")) {
      const [, action, id] = data.split(":");
      const inv = await store.invoice(id);
      if (!inv || inv.merchantId !== m.id) return answer(q.id, "Not found");
      if (action === "cancel") {
        if (inv.status !== "pending") return answer(q.id, `Already ${inv.status}`);
        const c = (await store.updateInvoice(id, { status: "cancelled" }))!;
        await answer(q.id, "Cancelled");
        return invoiceChanged(c, "pending");
      }
      const before = inv.status;
      const after = await detectPayment(inv);
      await answer(q.id, after.status === "paid" ? "Paid ✅" : after.status === "expired" ? "Expired" : "Not paid yet");
      if (after.status !== before) return invoiceChanged(after, before);
      return;
    }
    await answer(q.id);
    switch (data) {
      case "menu:charge":
        await store.setConversation(chatId, { step: "await_amount" });
        return send(chatId, `How much? Type an amount, e.g. <code>${m.currency === "NGN" ? "15000 jollof rice" : "12.50 coffee"}</code>`);
      case "menu:sales":
        return sales(m);
      case "menu:rates":
        return rates(m);
      case "menu:wallet":
        return wallet(m);
      case "menu:settings":
        return settings(m);
      case "menu:currency":
        return send(chatId, "Which currency do you price in?", currencyKeyboard());
      case "menu:payout":
        return askPayout(m);
    }
  } catch (e) {
    console.error("[bot]", e);
    if (e instanceof PajError) return send(chatId, `Bank partner error: ${esc(e.message)}`);
    return send(chatId, `Something went wrong: ${esc((e as Error).message)}`);
  }
}

import { z } from "zod";
import { ApiError, authenticate, checkWebhookUrl, handle, json, preflight } from "@/lib/api";
import { store, type Merchant } from "@/lib/store";

const view = (m: Merchant) => ({
  object: "account",
  id: m.id,
  name: m.name,
  default_currency: m.currency,
  settlement: m.settle ? { type: m.settle.type, address: m.settle.address, ...(m.settle.type === "bank" ? { bank_name: m.settle.bankName, account_last4: m.settle.accountLast4 } : {}) } : null,
  webhook_url: m.api?.webhookUrl ?? null,
  key_hint: m.api ? `sk_live_…${m.api.keyHint}` : null,
});

/** Who this key belongs to and where its money goes. */
export const GET = handle(async (req: Request) => json(view(await authenticate(req))));

const Patch = z.object({ webhook_url: z.string().nullable().optional(), name: z.string().min(1).max(40).optional() });

/** Set the webhook URL (null to turn it off) or the shop name shown on checkout. */
export const PATCH = handle(async (req: Request) => {
  const m = await authenticate(req);
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new ApiError(400, "invalid_request", p.error.issues[0].message);
  const next: Merchant = { ...m, name: p.data.name ?? m.name };
  if (p.data.webhook_url !== undefined) next.api = { ...m.api!, webhookUrl: p.data.webhook_url === null ? null : checkWebhookUrl(p.data.webhook_url) };
  return json(view(await store.saveMerchant(next)));
});

export const OPTIONS = preflight;

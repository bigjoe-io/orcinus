import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { checkoutObject } from "./api";
import { store, type Invoice, type Merchant } from "./store";

/**
 * Signed webhooks to the merchant's server.
 *
 *   POST <webhook_url>
 *   Orcinus-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with the webhook secret>
 *   { "id": "evt_…", "type": "checkout.paid", "created_at": "…", "data": { <checkout> } }
 */

export type EventType = "checkout.paid" | "checkout.expired" | "checkout.cancelled" | "checkout.test";

export const sign = (secret: string, t: number, body: string) => createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Posts one event, retrying twice. Returns the last HTTP status (null if unreachable). */
export async function post(m: Merchant, type: EventType, data: unknown): Promise<{ ok: boolean; status: number | null }> {
  if (!m.api?.webhookUrl) return { ok: false, status: null };
  const body = JSON.stringify({ id: `evt_${randomBytes(10).toString("hex")}`, type, created_at: new Date().toISOString(), data });
  let status: number | null = null;
  for (const wait of [0, 1_000, 3_000]) {
    if (wait) await sleep(wait);
    const t = Math.floor(Date.now() / 1000);
    try {
      const r = await fetch(m.api.webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "Orcinus-Webhooks/1", "orcinus-signature": `t=${t},v1=${sign(m.api.webhookSecret, t, body)}` },
        body,
        signal: AbortSignal.timeout(8_000),
        redirect: "manual",
      });
      status = r.status;
      if (r.ok) return { ok: true, status };
      if (r.status >= 400 && r.status < 500 && r.status !== 429) break; // their bug, retrying won't help
    } catch {
      status = null;
    }
  }
  return { ok: false, status };
}

const EVENT: Partial<Record<Invoice["status"], EventType>> = { paid: "checkout.paid", expired: "checkout.expired", cancelled: "checkout.cancelled" };

/** Sends the event for the invoice's current status, once. */
export async function deliverWebhook(inv: Invoice) {
  const type = EVENT[inv.status];
  if (!type || inv.webhooks?.[type]) return;
  const m = await store.merchant(inv.merchantId);
  if (!m?.api?.webhookUrl) return;
  // Claim the event first so two watchers don't both send it.
  const fresh = await store.invoice(inv.id);
  if (fresh?.webhooks?.[type]) return;
  await store.updateInvoice(inv.id, { webhooks: { ...fresh?.webhooks, [type]: { at: Date.now(), ok: false, status: null } } });
  const r = await post(m, type, checkoutObject(fresh ?? inv));
  const latest = await store.invoice(inv.id);
  await store.updateInvoice(inv.id, { webhooks: { ...latest?.webhooks, [type]: { at: Date.now(), ...r } } });
}

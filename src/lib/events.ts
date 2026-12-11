import "server-only";
import { announceInvoice } from "./bot";
import type { Invoice, InvoiceStatus } from "./store";
import { deliverWebhook } from "./webhooks";

/** Everything that should happen when a checkout changes status: Telegram update + merchant webhook. */
export async function invoiceChanged(after: Invoice, before: InvoiceStatus) {
  if (after.status === before) return;
  const results = await Promise.allSettled([announceInvoice(after, after.status === "paid"), deliverWebhook(after)]);
  for (const r of results) if (r.status === "rejected") console.error("[events]", after.id, (r.reason as Error)?.message);
}

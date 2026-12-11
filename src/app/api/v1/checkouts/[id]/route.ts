import { authenticate, checkoutObject, handle, json, ownCheckout, preflight, rateLimit } from "@/lib/api";
import { invoiceChanged } from "@/lib/events";
import { detectPayment } from "@/lib/payments";

/** Retrieve a checkout. Checks the chain (and the bank partner) for its payment first. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/v1/checkouts/[id]">) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  let inv = await ownCheckout(m, (await ctx.params).id);
  if (inv.status === "pending" || inv.status === "expired") {
    const before = inv.status;
    inv = await detectPayment(inv).catch(() => inv);
    await invoiceChanged(inv, before);
  }
  return json(checkoutObject(inv));
});

export const OPTIONS = preflight;

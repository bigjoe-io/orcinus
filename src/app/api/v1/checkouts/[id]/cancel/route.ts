import { ApiError, authenticate, checkoutObject, handle, json, ownCheckout, preflight } from "@/lib/api";
import { invoiceChanged } from "@/lib/events";
import { store } from "@/lib/store";

/** Cancel a pending checkout. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/checkouts/[id]/cancel">) => {
  const m = await authenticate(req);
  const inv = await ownCheckout(m, (await ctx.params).id);
  if (inv.status !== "pending") throw new ApiError(409, "invalid_state", `This checkout is already ${inv.status}`);
  if (inv.bank && inv.bank.status !== "INIT" && inv.bank.status !== "ERROR")
    throw new ApiError(409, "invalid_state", "A bank transfer for this checkout is already being processed");
  const after = (await store.updateInvoice(inv.id, { status: "cancelled" }))!;
  await invoiceChanged(after, "pending");
  return json(checkoutObject(after));
});

export const OPTIONS = preflight;

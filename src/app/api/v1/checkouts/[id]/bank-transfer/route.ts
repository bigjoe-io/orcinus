import { ApiError, authenticate, checkoutObject, handle, json, ownCheckout, preflight, rateLimit } from "@/lib/api";
import { partner } from "@/lib/api-kyc";
import { isCustomerId } from "@/lib/kyc";
import { KycRequired, startBankTransfer } from "@/lib/payments";

/**
 * Naira bank transfer: returns a Nigerian account number for this checkout.
 * Body: { customer_id } from a verified POST /customers/verify. The customer
 * pays the exact amount from any bank app; USDC is sent to you.
 * Calling it again returns the same account.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/checkouts/[id]/bank-transfer">) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const inv = await ownCheckout(m, (await ctx.params).id);
  if (inv.bank && inv.bank.status !== "ERROR") return json(checkoutObject(inv));
  const b = (await req.json().catch(() => ({}))) as { customer_id?: string };
  if (!isCustomerId(b.customer_id)) throw new ApiError(400, "customer_required", "Pass customer_id from a verified POST /v1/customers/verify");
  const customer = b.customer_id;
  try {
    return json(checkoutObject(await partner(() => startBankTransfer(inv, customer))));
  } catch (e) {
    if (e instanceof ApiError && e.message === new KycRequired().message) throw new ApiError(403, "customer_not_verified", "This customer hasn't finished verification");
    throw e;
  }
});

export const OPTIONS = preflight;

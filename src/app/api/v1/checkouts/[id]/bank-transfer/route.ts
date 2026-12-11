import { ApiError, authenticate, checkoutObject, handle, json, ownCheckout, preflight, rateLimit } from "@/lib/api";
import { PayError, startBankTransfer } from "@/lib/payments";

/**
 * Naira bank transfer: returns a Nigerian account number for this checkout.
 * The customer pays the exact amount from any bank app; USDC is sent to you.
 * Calling it again returns the same account.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/checkouts/[id]/bank-transfer">) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const inv = await ownCheckout(m, (await ctx.params).id);
  try {
    return json(checkoutObject(await startBankTransfer(inv)));
  } catch (e) {
    throw new ApiError(e instanceof PayError ? 400 : 502, e instanceof PayError ? "invalid_request" : "bank_partner_error", (e as Error).message);
  }
});

export const OPTIONS = preflight;

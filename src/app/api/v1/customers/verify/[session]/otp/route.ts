import { ApiError, authenticate, handle, json, preflight, rateLimit } from "@/lib/api";
import { kycObject, partner } from "@/lib/api-kyc";
import { isCustomerId, verifyKyc } from "@/lib/kyc";

/** Confirms the WhatsApp code. Body: { otp, customer_id }. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/customers/verify/[session]/otp">) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const b = (await req.json().catch(() => ({}))) as { otp?: string; customer_id?: string };
  if (!isCustomerId(b.customer_id)) throw new ApiError(400, "invalid_request", "customer_id is required (from POST /customers/verify)");
  const { session } = await ctx.params;
  return json(kycObject(await partner(() => verifyKyc(session, b.otp, b.customer_id as string))));
});

export const OPTIONS = preflight;

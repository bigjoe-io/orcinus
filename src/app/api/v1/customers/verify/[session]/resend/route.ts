import { authenticate, handle, json, preflight, rateLimit } from "@/lib/api";
import { partner } from "@/lib/api-kyc";
import { resendKyc } from "@/lib/kyc";

/** Sends the WhatsApp code again (at most once a minute). */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/customers/verify/[session]/resend">) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const { session } = await ctx.params;
  const r = await partner(() => resendKyc(session));
  return json({ object: "customer_verification_resend", masked_phone: r.maskedPhone, expires_at: r.expiresAt });
});

export const OPTIONS = preflight;

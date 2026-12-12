import { authenticate, handle, json, preflight, rateLimit } from "@/lib/api";
import { kycObject, partner } from "@/lib/api-kyc";
import { startKyc } from "@/lib/kyc";

/**
 * Starts ID verification for a naira bank-transfer customer.
 * Body: { id_type: "BVN" | "NIN", id_number: "11 digits" }.
 * PAJ sends a code by WhatsApp to the phone on that ID. Returns the customer_id
 * to pass to /checkouts/:id/bank-transfer once verified.
 */
export const POST = handle(async (req: Request) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const b = (await req.json().catch(() => ({}))) as { id_type?: string; id_number?: string };
  return json(kycObject(await partner(() => startKyc(b.id_type, b.id_number))), 201);
});

export const OPTIONS = preflight;

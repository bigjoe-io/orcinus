import "server-only";
import { ApiError } from "./api";
import type { KycResult } from "./kyc";
import { PayError } from "./payments";

export const kycObject = (k: KycResult) => ({
  object: "customer_verification",
  customer_id: k.customer,
  status: k.status.toLowerCase(),
  session_id: k.sessionId,
  masked_phone: k.maskedPhone,
  expires_at: k.expiresAt,
  message: k.message,
});

/** PayErrors are the caller's to fix (400); anything else is the bank partner (502). */
export async function partner<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof PayError) throw new ApiError(400, "invalid_request", e.message);
    throw new ApiError(502, "bank_partner_error", (e as Error).message);
  }
}

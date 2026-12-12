import "server-only";
import { createHmac } from "node:crypto";
import { config } from "./config";
import { PayError } from "./payments";
import { paj, PajError, type KycIdType, type KycSession } from "./paj";

/**
 * PAJ only creates bank-transfer (on-ramp) orders for verified customers.
 * A customer verifies once with their BVN or NIN plus a WhatsApp code; after
 * that, their customer id is reused on every checkout.
 *
 * The customer id is an HMAC of the ID number, so the same person always maps
 * to the same verified PAJ customer and Orcinus never stores the BVN/NIN.
 */
export function customerIdFor(idType: KycIdType, idNumber: string) {
  const key = process.env.KYC_ID_SECRET || config.PAJ_API_KEY || "orcinus";
  return "c_" + createHmac("sha256", key).update(`${idType}:${idNumber}`).digest("hex").slice(0, 32);
}

export const isCustomerId = (v: unknown): v is string => typeof v === "string" && /^c_[a-f0-9]{32}$/.test(v);

export type KycResult = {
  customer: string;
  status: KycSession["status"];
  sessionId: string | null;
  maskedPhone: string | null;
  expiresAt: string | null;
  message: string | null;
};

const DECLINED: Record<string, string> = {
  ID_NOT_VERIFIED: "We couldn't verify that ID. Check the number, or pay with a token instead.",
  ATTEMPTS_EXCEEDED: "Too many wrong codes today. Try again tomorrow, or pay with a token.",
  ALREADY_LINKED: "That ID is already linked to another account.",
};

function result(s: KycSession, customer: string): KycResult {
  return {
    customer,
    status: s.status,
    sessionId: s.sessionId ?? null,
    maskedPhone: s.maskedPhone ?? null,
    expiresAt: s.expiresAt ?? null,
    message:
      s.status === "DECLINED"
        ? (DECLINED[s.declineCode ?? ""] ?? "Verification was declined. Pay with a token instead.")
        : s.status === "IN_REVIEW"
          ? "Your ID is being reviewed by the bank partner. Pay with a token for now; bank transfer unlocks once approved."
          : null,
  };
}

function friendly(e: unknown, step: "start" | "otp" | "resend"): never {
  if (e instanceof PajError) {
    if (e.status === 403) throw new PayError("Bank transfer is paused while our bank partner switches on ID checks. Pay with a token for now.");
    if (e.status === 409) throw new PayError("That ID doesn't match the one this customer verified with before.");
    if (e.status === 429) throw new PayError(step === "start" ? "A code was just sent. Wait a minute before asking again." : "Too many tries. Wait a minute and try again.");
    if (e.status === 400 && step === "otp") throw new PayError("That code is wrong or has expired. Check WhatsApp and try again.");
    if (e.status === 400 && step === "resend") throw new PayError("That code has expired. Start again.");
    if (e.status === 404) throw new PayError("That verification has expired. Start again.");
    if (e.status === 400) throw new PayError(e.message);
  }
  throw e;
}

export async function startKyc(idType: unknown, idNumber: unknown): Promise<KycResult> {
  if (idType !== "BVN" && idType !== "NIN") throw new PayError("Choose BVN or NIN");
  const num = String(idNumber ?? "").replace(/\D/g, "");
  if (num.length !== 11) throw new PayError(`Your ${idType} is 11 digits`);
  const customer = customerIdFor(idType, num);
  try {
    return result(await paj.kycStart({ customer, idType, idNumber: num }), customer);
  } catch (e) {
    friendly(e, "start");
  }
}

export async function verifyKyc(sessionId: unknown, otp: unknown, customer: string): Promise<KycResult> {
  if (typeof sessionId !== "string" || !sessionId) throw new PayError("Start verification first");
  const code = String(otp ?? "").replace(/\s/g, "");
  if (!/^\d{4,8}$/.test(code)) throw new PayError("Enter the code from WhatsApp");
  try {
    return result(await paj.kycVerify(sessionId, code), customer);
  } catch (e) {
    friendly(e, "otp");
  }
}

export async function resendKyc(sessionId: unknown) {
  if (typeof sessionId !== "string" || !sessionId) throw new PayError("Start verification first");
  try {
    const r = await paj.kycResend(sessionId);
    return { maskedPhone: r.maskedPhone ?? null, expiresAt: r.expiresAt ?? null };
  } catch (e) {
    friendly(e, "resend");
  }
}

/** Is this customer verified with PAJ? */
export async function customerVerified(customer: string) {
  try {
    const c = await paj.customer(customer);
    return c?.status === "VERIFIED";
  } catch (e) {
    friendly(e, "start");
  }
}

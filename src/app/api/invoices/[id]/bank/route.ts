import { NextResponse } from "next/server";
import { customerVerified, isCustomerId, resendKyc, startKyc, verifyKyc } from "@/lib/kyc";
import { KycRequired, PayError, publicInvoice, startBankTransfer } from "@/lib/payments";
import { store } from "@/lib/store";

/**
 * Bank transfer for a checkout. PAJ needs the customer verified (BVN/NIN + a
 * WhatsApp code) once, then gives a naira account for this payment.
 *
 *   { action: "start", customer }            → invoice with bank details, or { kyc: "required" }
 *   { action: "kyc", idType, idNumber }      → { kyc: { status, sessionId, maskedPhone, ... } } (or the invoice if already verified)
 *   { action: "otp", sessionId, otp, customer } → invoice once verified
 *   { action: "resend", sessionId }          → { maskedPhone }
 */
export async function POST(req: Request, ctx: RouteContext<"/api/invoices/[id]/bank">) {
  const { id } = await ctx.params;
  const inv = await store.invoice(id);
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = body.action ?? "start";

  const transfer = async (customer: string) => NextResponse.json({ invoice: publicInvoice(await startBankTransfer(inv, customer)), customer });

  try {
    // An account was already made for this invoice: show it again.
    if (inv.bank && inv.bank.status !== "ERROR" && action === "start") return NextResponse.json({ invoice: publicInvoice(inv) });

    if (action === "start") {
      if (!isCustomerId(body.customer)) return NextResponse.json({ kyc: "required" });
      if (!(await customerVerified(body.customer))) return NextResponse.json({ kyc: "required" });
      return await transfer(body.customer);
    }
    if (action === "kyc") {
      const k = await startKyc(body.idType, body.idNumber);
      if (k.status === "VERIFIED") return await transfer(k.customer);
      return NextResponse.json({ kyc: k });
    }
    if (action === "otp") {
      if (!isCustomerId(body.customer)) throw new PayError("Start verification first");
      const k = await verifyKyc(body.sessionId, body.otp, body.customer);
      if (k.status === "VERIFIED") return await transfer(k.customer);
      return NextResponse.json({ kyc: k });
    }
    if (action === "resend") return NextResponse.json({ resent: await resendKyc(body.sessionId) });
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    if (e instanceof KycRequired) return NextResponse.json({ kyc: "required" });
    const msg = e instanceof PayError ? e.message : `The bank partner couldn't create an account: ${(e as Error).message}`;
    if (!(e instanceof PayError)) console.error("[bank]", e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

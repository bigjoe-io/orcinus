import { NextResponse } from "next/server";
import { PayError, publicInvoice, startBankTransfer } from "@/lib/payments";
import { store } from "@/lib/store";

/** POST: get (or reuse) the naira account the customer pays into for this invoice. */
export async function POST(_req: Request, ctx: RouteContext<"/api/invoices/[id]/bank">) {
  const { id } = await ctx.params;
  const inv = await store.invoice(id);
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json(publicInvoice(await startBankTransfer(inv)));
  } catch (e) {
    const msg = e instanceof PayError ? e.message : `The bank partner couldn't create an account: ${(e as Error).message}`;
    if (!(e instanceof PayError)) console.error("[bank]", e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

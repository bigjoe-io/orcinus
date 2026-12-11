import { NextResponse } from "next/server";
import { announceInvoice } from "@/lib/bot";
import { detectPayment, publicInvoice } from "@/lib/payments";
import { store } from "@/lib/store";

/** Invoice status for the checkout page. Also looks for the payment (throttled per invoice). */
const g = globalThis as unknown as { __lastCheck?: Map<string, number> };
const lastCheck = (g.__lastCheck ??= new Map());

export async function GET(_req: Request, ctx: RouteContext<"/api/invoices/[id]">) {
  const { id } = await ctx.params;
  let inv = await store.invoice(id);
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (inv.status === "pending" && Date.now() - (lastCheck.get(id) ?? 0) > 3_000) {
    lastCheck.set(id, Date.now());
    const before = inv.status;
    inv = await detectPayment(inv).catch(() => inv!);
    if (inv.status !== before) void announceInvoice(inv, inv.status === "paid").catch(() => undefined);
  }
  return NextResponse.json(publicInvoice(inv));
}

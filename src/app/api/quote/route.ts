import { NextResponse } from "next/server";
import { quoteInvoice } from "@/lib/payments";
import { store } from "@/lib/store";
import { isBase58Address } from "@/lib/tokens";

/** GET /api/quote?invoice=inv_…&token=<mint>: what paying with this token costs, and whether it's liquid enough. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const inv = await store.invoice(u.searchParams.get("invoice") ?? "");
  const mint = u.searchParams.get("token") ?? "";
  if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (!isBase58Address(mint)) return NextResponse.json({ error: "Invalid token address" }, { status: 400 });
  try {
    const q = await quoteInvoice(inv, mint);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { quote, ...rest } = q;
    return NextResponse.json(rest);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { holdingOptions } from "@/lib/payments";
import { isSolanaAddress } from "@/lib/solana";
import { store } from "@/lib/store";

/** GET /api/holdings?invoice=…&owner=…: the connected wallet's tokens, valued by CoinGecko, best options first. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const inv = await store.invoice(u.searchParams.get("invoice") ?? "");
  const owner = u.searchParams.get("owner") ?? "";
  if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (!isSolanaAddress(owner)) return NextResponse.json({ error: "Invalid wallet" }, { status: 400 });
  try {
    return NextResponse.json(await holdingOptions(inv, owner));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { checkOpenInvoices } from "@/lib/runtime";

/**
 * Looks for payments to every open checkout and sends their webhooks.
 * For hosts with no background process (Vercel): call it every minute from a
 * scheduler with `Authorization: Bearer $CRON_SECRET`.
 */
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const t = Date.now();
  const n = await checkOpenInvoices();
  return NextResponse.json({ checked: n, ms: Date.now() - t });
}

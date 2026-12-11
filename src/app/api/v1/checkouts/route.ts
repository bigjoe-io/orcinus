import { z } from "zod";
import { ApiError, authenticate, checkoutObject, handle, json, preflight, rateLimit } from "@/lib/api";
import { CURRENCY_CODES, type Currency } from "@/lib/currencies";
import { createInvoice } from "@/lib/payments";
import { store } from "@/lib/store";

const Body = z.object({
  amount: z.number().positive(),
  currency: z.enum(CURRENCY_CODES as [Currency, ...Currency[]]).optional(),
  description: z.string().max(120).optional(),
  reference: z.string().max(100).optional(),
  metadata: z.record(z.string().max(40), z.string().max(500)).optional(),
  redirect_url: z.url({ protocol: /^https?$/ }).optional(),
  expires_in_minutes: z.number().int().min(5).max(1440).optional(),
});

/** Create a checkout. */
export const POST = handle(async (req: Request) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const raw = await req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, "invalid_request", `${issue.path.join(".") || "body"}: ${issue.message}`);
  }
  const b = parsed.data;
  if (b.metadata && Object.keys(b.metadata).length > 20) throw new ApiError(400, "invalid_request", "metadata: at most 20 keys");
  try {
    const inv = await createInvoice(m, b.amount, b.description ?? null, {
      currency: b.currency,
      source: "api",
      reference: b.reference ?? null,
      metadata: b.metadata ?? null,
      redirectUrl: b.redirect_url ?? null,
      ttlMin: b.expires_in_minutes,
    });
    return json(checkoutObject(inv), 201);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "invalid_request", (e as Error).message);
  }
});

/** List recent checkouts, newest first. ?limit=1..100 */
export const GET = handle(async (req: Request) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 20));
  const list = await store.invoicesFor(m.id, limit);
  return json({ object: "list", data: list.map(checkoutObject) });
});

export const OPTIONS = preflight;

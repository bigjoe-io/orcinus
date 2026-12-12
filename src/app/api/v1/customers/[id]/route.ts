import { ApiError, authenticate, handle, json, preflight, rateLimit } from "@/lib/api";
import { partner } from "@/lib/api-kyc";
import { isCustomerId } from "@/lib/kyc";
import { paj } from "@/lib/paj";

/** Is this customer verified for bank transfers? */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/v1/customers/[id]">) => {
  const m = await authenticate(req);
  rateLimit(m.id);
  const { id } = await ctx.params;
  if (!isCustomerId(id)) throw new ApiError(404, "not_found", "No such customer");
  const c = await partner(() => paj.customer(id));
  if (!c) throw new ApiError(404, "not_found", "No such customer");
  return json({ object: "customer", id, status: c.status.toLowerCase(), verified: c.status === "VERIFIED" });
});

export const OPTIONS = preflight;

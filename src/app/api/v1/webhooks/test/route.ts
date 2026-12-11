import { ApiError, authenticate, handle, json, preflight } from "@/lib/api";
import { post } from "@/lib/webhooks";

/** Sends a signed checkout.test event to your webhook URL. */
export const POST = handle(async (req: Request) => {
  const m = await authenticate(req);
  if (!m.api?.webhookUrl) throw new ApiError(400, "invalid_request", "Set webhook_url first (PATCH /api/v1/account, or /webhook in Orca)");
  const r = await post(m, "checkout.test", { object: "checkout", id: "inv_test", status: "paid", test: true });
  return json({ delivered: r.ok, status: r.status, url: m.api.webhookUrl });
});

export const OPTIONS = preflight;

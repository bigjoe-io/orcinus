import QRCode from "qrcode";
import { checkoutUrl } from "@/lib/payments";
import { store } from "@/lib/store";

/** QR code (SVG) of the hosted checkout page. Public: it only encodes the checkout link. */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/checkouts/[id]/qr">) {
  const { id } = await ctx.params;
  if (!(await store.invoice(id))) return new Response("Not found", { status: 404 });
  const svg = await QRCode.toString(checkoutUrl(id), { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600" } });
}

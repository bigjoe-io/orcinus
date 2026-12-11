import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Checkout } from "@/components/checkout";
import { config } from "@/lib/config";
import { formatFiat } from "@/lib/currencies";
import { publicInvoice, refreshExpiry } from "@/lib/payments";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/pay/[id]">): Promise<Metadata> {
  const inv = await store.invoice((await params).id);
  return { title: inv ? `Pay ${formatFiat(inv.fiat, inv.currency)} to ${inv.merchantName}` : "Checkout", robots: { index: false } };
}

export default async function PayPage({ params }: PageProps<"/pay/[id]">) {
  const inv = await store.invoice((await params).id);
  if (!inv) notFound();
  return <Checkout initial={publicInvoice(await refreshExpiry(inv))} baseUrl={config.PUBLIC_URL} />;
}

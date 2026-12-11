import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap", axes: ["opsz"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_URL ?? "http://localhost:3000"),
  title: { default: "Orcinus: price in your currency, get paid in any token", template: "%s | Orcinus" },
  description:
    "A Solana Pay checkout in Telegram. Merchants price in NGN, EUR, GBP, CAD, AUD, MYR or PHP; customers pay with any token they hold; merchants receive USDC, or naira in their bank. Live prices and liquidity checks from CoinGecko.",
  applicationName: "Orcinus",
  openGraph: { type: "website", siteName: "Orcinus", title: "Orcinus: get paid in any token" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}

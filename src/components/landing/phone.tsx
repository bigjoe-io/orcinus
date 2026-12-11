import { CheckCheck, ChevronLeft, MoreVertical, Paperclip, ShieldCheck, Smile } from "lucide-react";
import QRCode from "qrcode";
import type { CSSProperties, ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

/** A phone bezel. Content scrolls inside the screen. */
export function PhoneFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative w-[300px] rounded-[3rem] bg-ink p-2.5 shadow-[0_40px_80px_-30px_rgb(10_18_48/0.55)]", className)}>
      <div className="relative isolate h-[600px] overflow-hidden rounded-[2.4rem] bg-white [clip-path:inset(0_round_2.4rem)]">
        <div className="absolute top-2.5 left-1/2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-ink" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

function Bubble({ out, children, at, className }: { out?: boolean; children: ReactNode; at: number; className?: string }) {
  return (
    <div className={cn("orca-msg flex", out ? "justify-end" : "justify-start")} style={delay(at)}>
      <div
        className={cn(
          "flow-root max-w-[86%] rounded-2xl px-3 py-2 text-[12.5px] leading-snug shadow-sm",
          out ? "rounded-br-md bg-[#e7f8d6] text-ink" : "rounded-bl-md bg-white text-ink",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

const Time = ({ t, read }: { t: string; read?: boolean }) => (
  <span className="float-right mt-1 ml-2 inline-flex items-center gap-0.5 text-[10px] text-[#7a8a6f]">
    {t}
    {read && <CheckCheck className="size-3 text-[#4fae4e]" />}
  </span>
);

/** A Telegram chat with Orca: the merchant types an amount, Orca replies with a QR, the customer pays. */
export async function TelegramChat({ amount = "₦15,000", note = "jollof rice", usdc = "10.96", paidWith = "595,838 BONK" }) {
  const qr = await QRCode.toString("https://t.me/OrcinusPayBot", { type: "svg", margin: 0, color: { dark: "#0b0f1a", light: "#ffffff" } });
  return (
    <div className="flex h-full flex-col bg-[#efe3d6]">
      <div className="z-10 flex items-center gap-2 rounded-t-[2.4rem] bg-white px-3 pt-10 pb-2.5">
        <ChevronLeft className="size-5 text-[#2f8ae0]" />
        <span className="flex size-8 items-center justify-center rounded-full bg-peach">
          <LogoMark className="size-5" />
        </span>
        <span className="flex-1 leading-tight">
          <span className="block text-[13px] font-semibold text-ink">Orca</span>
          <span className="block text-[11px] text-[#8b8f99]">bot</span>
        </span>
        <MoreVertical className="size-4 text-[#8b8f99]" />
      </div>

      <div
        className="flex flex-1 flex-col justify-start gap-2 overflow-hidden px-3 py-3"
        style={{ backgroundImage: "radial-gradient(rgb(255 255 255 / 0.5) 1px, transparent 1px)", backgroundSize: "14px 14px" }}
      >
        <Bubble out at={0.3}>
          {amount.replace("₦", "").replace(",", "")} {note}
          <Time t="12:04" read />
        </Bubble>
        <Bubble at={1.1} className="w-full p-1.5">
          <div className="rounded-xl bg-white p-2">
            <div className="mx-auto size-28 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
          </div>
          <div className="flow-root px-1.5 pt-1.5">
            <p className="font-semibold">
              {amount} · {note}
            </p>
            <p className="text-[11.5px] text-[#55606f]">= {usdc} USDC · scan to pay with any token</p>
            <Time t="12:04" />
          </div>
        </Bubble>
        {/* Inline keyboard: Telegram draws it under the message, not inside it. */}
        <div className="orca-msg -mt-1 grid w-[86%] grid-cols-2 gap-1" style={delay(1.3)}>
          <span className="rounded-md bg-black/25 px-2 py-1.5 text-center text-[11px] font-medium whitespace-nowrap text-white">Check payment</span>
          <span className="rounded-md bg-black/25 px-2 py-1.5 text-center text-[11px] font-medium whitespace-nowrap text-white">Open checkout</span>
        </div>
        <Bubble at={2.6}>
          <b>{amount} received</b> for {note}
          <br />
          Paid with {paidWith} → {usdc} USDC
          <Time t="12:05" />
        </Bubble>
      </div>

      <div className="flex items-center gap-2 bg-white px-3 py-2.5">
        <Paperclip className="size-4 text-[#8b8f99]" />
        <span className="flex-1 rounded-full bg-[#f4f6f8] px-3 py-1.5 text-[12px] text-[#9aa1ad]">Message</span>
        <Smile className="size-4 text-[#8b8f99]" />
      </div>
    </div>
  );
}

/** The customer's side: the checkout as it looks on a phone. */
export function CheckoutScreen() {
  const chips = ["Best token", "USDC", "SOL", "BONK", "JUP", "WIF"];
  return (
    <div className="flex h-full flex-col bg-[#fbf4ee] px-4 pt-12 pb-5 text-ink">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold">
        <LogoMark className="size-4" /> Orcinus
      </div>
      <p className="mt-5 text-[11px] text-[#6b7280]">Pay Mama&apos;s Kitchen</p>
      <p className="font-mono text-[34px] leading-none font-semibold tracking-tight">₦15,000</p>
      <p className="mt-1 text-[11px] text-[#6b7280]">jollof rice · = 10.96 USDC</p>

      <p className="mt-5 text-[11px] font-medium">Pay with</p>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {chips.map((c) => (
          <span
            key={c}
            className={cn("rounded-full border px-2.5 py-1 text-[10.5px] font-medium", c === "BONK" ? "border-primary bg-primary text-white" : "border-[#eadfd6] bg-white")}
          >
            {c}
          </span>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-white p-3 shadow-sm">
        <p className="text-[10.5px] text-[#6b7280]">You pay about</p>
        <p className="font-mono text-[20px] font-semibold">595,838 BONK</p>
        <div className="mt-2 grid grid-cols-3 gap-1 text-[10px]">
          <span>
            <span className="block text-[#6b7280]">Liquidity</span>
            <span className="font-mono">$1.3M</span>
          </span>
          <span>
            <span className="block text-[#6b7280]">24h vol</span>
            <span className="font-mono">$387K</span>
          </span>
          <span>
            <span className="block text-[#6b7280]">Impact</span>
            <span className="font-mono">0.29%</span>
          </span>
        </div>
        <p className="mt-2 flex items-center gap-1 rounded-xl bg-success-soft px-2 py-1.5 text-[10.5px] text-success">
          <ShieldCheck className="size-3.5" /> Liquidity check passed
        </p>
      </div>

      <span className="mt-auto rounded-full bg-primary py-3 text-center text-[13px] font-semibold text-white">Pay ₦15,000 with BONK</span>
      <p className="mt-2 text-center text-[9.5px] text-[#6b7280]">Data by CoinGecko · Swap by Jupiter</p>
    </div>
  );
}

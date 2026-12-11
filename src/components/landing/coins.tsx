import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Coins drawn in code (no third-party logos): a disc, a rim, a shine and the ticker. */
const COIN_STYLES: Record<string, { bg: string; fg: string }> = {
  SOL: { bg: "linear-gradient(135deg,#9945ff 0%,#5b5fe8 50%,#14f195 100%)", fg: "#ffffff" },
  USDC: { bg: "linear-gradient(135deg,#3e8bff 0%,#2775ca 100%)", fg: "#ffffff" },
  USDT: { bg: "linear-gradient(135deg,#3ccf9c 0%,#26a17b 100%)", fg: "#ffffff" },
  BONK: { bg: "linear-gradient(135deg,#ffc24b 0%,#f7931a 100%)", fg: "#3b1d00" },
  JUP: { bg: "linear-gradient(135deg,#c7f284 0%,#33c5a6 100%)", fg: "#06281f" },
  WIF: { bg: "linear-gradient(135deg,#f7d9b5 0%,#c58b5b 100%)", fg: "#3a210c" },
  JTO: { bg: "linear-gradient(135deg,#bfe7c4 0%,#4fae7b 100%)", fg: "#0c2c1a" },
  PYTH: { bg: "linear-gradient(135deg,#a58bff 0%,#6c4df0 100%)", fg: "#ffffff" },
  RAY: { bg: "linear-gradient(135deg,#5ad1f5 0%,#6c58f0 100%)", fg: "#ffffff" },
  "₦": { bg: "linear-gradient(135deg,#ff9a62 0%,#f2652a 100%)", fg: "#ffffff" },
  "€": { bg: "linear-gradient(135deg,#ff9a62 0%,#f2652a 100%)", fg: "#ffffff" },
  "£": { bg: "linear-gradient(135deg,#ff9a62 0%,#f2652a 100%)", fg: "#ffffff" },
};

export function Coin({ symbol, size = 48, className, style }: { symbol: string; size?: number; className?: string; style?: CSSProperties }) {
  const c = COIN_STYLES[symbol] ?? COIN_STYLES.USDC;
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight shadow-[0_10px_24px_-8px_rgb(10_18_48/0.45)]", className)}
      style={{ width: size, height: size, background: c.bg, color: c.fg, fontSize: size * (symbol.length > 3 ? 0.24 : 0.3), ...style }}
    >
      <span className="absolute inset-[7%] rounded-full border border-white/40" />
      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.55),transparent_45%)]" />
      <span className="relative">{symbol}</span>
    </span>
  );
}

/**
 * A ring of coins orbiting a centre. It turns on its own (CSS animation) and
 * turns further as the page scrolls (`--scroll`, set by ScrollMotion). Each
 * coin counter-rotates so its ticker stays upright.
 */
export function CoinOrbit({
  coins,
  radius,
  size = 48,
  seconds = 60,
  scrollFactor = 0.06,
  reverse = false,
  ring = true,
  className,
}: {
  coins: string[];
  radius: number;
  size?: number;
  seconds?: number;
  scrollFactor?: number;
  reverse?: boolean;
  ring?: boolean;
  className?: string;
}) {
  const dir = reverse ? -1 : 1;
  const spin: CSSProperties = { animation: `orca-spin ${seconds}s linear infinite${reverse ? " reverse" : ""}` };
  const unspin: CSSProperties = { animation: `orca-spin ${seconds}s linear infinite${reverse ? "" : " reverse"}` };
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute top-1/2 left-1/2", className)}
      style={{ width: radius * 2, height: radius * 2, marginLeft: -radius, marginTop: -radius }}
    >
      {ring && <div className="absolute inset-0 rounded-full border border-dashed border-current opacity-25" />}
      <div className="absolute inset-0" style={{ transform: `rotate(calc(var(--scroll, 0) * ${scrollFactor * dir}deg))` }}>
        <div className="absolute inset-0" style={spin}>
          {coins.map((s, i) => {
            const angle = (360 / coins.length) * i;
            return (
              <div
                key={`${s}-${i}`}
                className="absolute top-1/2 left-1/2"
                style={{ transform: `rotate(${angle}deg) translateX(${radius}px) rotate(${-angle}deg)`, marginLeft: -size / 2, marginTop: -size / 2 }}
              >
                <div style={{ transform: `rotate(calc(var(--scroll, 0) * ${-scrollFactor * dir}deg))` }}>
                  <div style={unspin}>
                    <Coin symbol={s} size={size} className="orca-bob" style={{ animationDelay: `${-i * 0.7}s` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

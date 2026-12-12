import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * Coins as real objects: the token's logo on both faces and a physical edge
 * made of thin slices in 3D, so turning a coin shows its thickness. No
 * gradients: depth comes from geometry and solid colours only.
 * Logos are CoinGecko's token images, stored in /public/tokens.
 */
type CoinSpec = { img?: string; glyph?: string; face: string; rim: string; rimDark: string; ink?: string };

const COINS: Record<string, CoinSpec> = {
  SOL: { img: "/tokens/SOL.png", face: "#0b0b10", rim: "#2a2a33", rimDark: "#17171d" },
  USDC: { img: "/tokens/USDC.png", face: "#2775ca", rim: "#1f5fa6", rimDark: "#184c86" },
  USDT: { img: "/tokens/USDT.png", face: "#26a17b", rim: "#1e8464", rimDark: "#176a50" },
  BONK: { img: "/tokens/BONK.png", face: "#f7a43a", rim: "#d9862a", rimDark: "#b86e1f" },
  JUP: { img: "/tokens/JUP.png", face: "#132a2b", rim: "#1f3d3d", rimDark: "#122828" },
  WIF: { img: "/tokens/WIF.png", face: "#c9986c", rim: "#a87a52", rimDark: "#8a6240" },
  JTO: { img: "/tokens/JTO.png", face: "#f1f1f1", rim: "#c9c9c9", rimDark: "#a8a8a8" },
  PYTH: { img: "/tokens/PYTH.png", face: "#e6dafe", rim: "#7a5fc4", rimDark: "#5f47a3" },
  RAY: { img: "/tokens/RAY.png", face: "#131a35", rim: "#2b3466", rimDark: "#1c2350" },
  "₦": { glyph: "₦", face: "#f2652a", rim: "#cf4f1a", rimDark: "#a93e12", ink: "#ffffff" },
  "€": { glyph: "€", face: "#e9b949", rim: "#c79530", rimDark: "#a57821", ink: "#5a3b05" },
  "£": { glyph: "£", face: "#d7d9de", rim: "#aeb2ba", rimDark: "#8d929c", ink: "#2b2f38" },
};

export function Coin({
  symbol,
  size = 48,
  tilt = 0,
  scrollTurn = 0.25,
  className,
  style,
}: {
  symbol: string;
  size?: number;
  /** Resting turn in degrees, so a group of coins doesn't face the same way. */
  tilt?: number;
  /** How fast it rocks as the page scrolls (0 = still). It never turns edge-on. */
  scrollTurn?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const c = COINS[symbol] ?? COINS.USDC;
  const thick = Math.max(4, Math.round(size * 0.11));
  const slices = Array.from({ length: thick * 2 }, (_, i) => i / 2 - thick / 2 + 0.25);
  const face = (back: boolean): CSSProperties => ({
    transform: `${back ? "rotateY(180deg) " : ""}translateZ(${thick / 2}px)`,
    background: c.face,
    borderColor: c.rim,
    borderWidth: Math.max(1.5, size * 0.045),
  });
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size, perspective: size * 6, ...style }} aria-hidden="true">
      {/* contact shadow */}
      <span className="absolute -bottom-[14%] left-[14%] h-[14%] w-[72%] rounded-[50%] bg-black/25 blur-[3px]" />
      <span
        className="absolute inset-0 [transform-style:preserve-3d]"
        style={{ transform: `rotateX(14deg) rotateY(calc(${tilt}deg + sin(var(--scroll, 0) * ${scrollTurn}deg) * 38deg))` }}
      >
        {/* edge: thin discs stacked through the coin's thickness, alternating like a reeded rim */}
        {slices.map((z, i) => (
          <span key={i} className="absolute inset-0 rounded-full" style={{ transform: `translateZ(${z}px)`, background: i % 2 ? c.rim : c.rimDark }} />
        ))}
        {[false, true].map((back) => (
          <span key={String(back)} className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full border-solid [backface-visibility:hidden]" style={face(back)}>
            {c.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.img} alt="" width={size} height={size} className="size-full rounded-full object-cover" draggable={false} />
            ) : (
              <span
                className="flex size-[82%] items-center justify-center rounded-full border font-bold"
                style={{ color: c.ink, borderColor: `${c.ink}55`, fontSize: size * 0.42, textShadow: `0 1px 0 ${c.rimDark}` }}
              >
                {c.glyph}
              </span>
            )}
            {/* a single solid glint where light catches the face */}
            <span className="absolute top-[9%] left-[16%] h-[22%] w-[34%] -rotate-[28deg] rounded-[50%] bg-white/25" />
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * A ring of coins orbiting a centre. It turns slowly on its own and further as
 * the page scrolls (`--scroll`, set by ScrollMotion); each coin counter-rotates
 * so it stays upright, and turns on its own axis as you scroll.
 */
export function CoinOrbit({
  coins,
  radius,
  size = 48,
  seconds = 90,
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
      {ring && <div className="absolute inset-0 rounded-full border border-current opacity-10" />}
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
                    <Coin symbol={s} size={size} tilt={-22 + ((i * 29) % 44)} scrollTurn={0.3 * (i % 2 ? 1 : -1)} />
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

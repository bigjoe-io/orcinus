import { ImageResponse } from "next/og";

/** PNG logo for wallets (Solana Pay requires an SVG, PNG or WebP icon). */
export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff", borderRadius: 48 }}>
        <svg width="120" height="120" viewBox="0 0 100 100" fill="#f2652a">
          <circle cx="32" cy="50" r="30" />
          <path d="M68 20a30 30 0 0 1 0 60z" />
        </svg>
      </div>
    ),
    { width: 200, height: 200 },
  );
}

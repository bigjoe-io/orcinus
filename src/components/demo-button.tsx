"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Creates a small real checkout for the demo merchant and opens it. */
export function DemoButton({ className, variant = "ghost", label = "Try a live checkout" }: { className?: string; variant?: "primary" | "ghost" | "inverse"; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const r = await fetch("/api/demo", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
          const j = await r.json().catch(() => ({}));
          if (r.ok && j.id) router.push(`/pay/${j.id}`);
          else {
            setErr(j.error ?? "Demo unavailable");
            setBusy(false);
          }
        }}
      >
        {busy && <Loader2 className="size-4 animate-spin" />} {label}
      </Button>
      {err && <span className="text-xs text-warning">{err}</span>}
    </span>
  );
}

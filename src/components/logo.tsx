import { cn } from "@/lib/utils";

/** The Paya "Convert" mark (a circle becoming a half circle), in Orcinus orange. */
export function LogoMark({ className, color = "#f2652a" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" fill={color} className={cn("size-7", className)}>
      <circle cx="32" cy="50" r="30" />
      <path d="M68 20a30 30 0 0 1 0 60z" />
    </svg>
  );
}

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className={cn("text-xl font-semibold tracking-tight", light ? "text-white" : "text-ink")}>Orcinus</span>
    </span>
  );
}

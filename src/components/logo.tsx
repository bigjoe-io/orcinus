import { cn } from "@/lib/utils";

/** Paya's "Convert" mark (a circle becoming a half circle), carried over to Orcinus. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" fill="currentColor" className={cn("size-7", className)}>
      <circle cx="32" cy="50" r="30" />
      <path d="M68 20a30 30 0 0 1 0 60z" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-lg font-semibold tracking-tight">Orcinus</span>
    </span>
  );
}

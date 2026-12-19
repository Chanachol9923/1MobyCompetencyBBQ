import { cn } from "@/lib/utils";

/**
 * A gold coin: what points are, wherever an amount of them is shown (owner,
 * 2026-12-20: "our currency is a coin", not a gem). Sized by `size` like a
 * lucide icon, so it can stand in for one.
 */
export function Coin({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={cn("shrink-0", className)}>
      <circle cx="12" cy="12.8" r="10" fill="#d08a00" />
      <circle cx="12" cy="11.6" r="10" fill="#ffc933" />
      <circle cx="12" cy="11.6" r="7" fill="none" stroke="#e8a400" strokeWidth="1.6" />
      <path d="M9.2 8.6h3.6a2.4 2.4 0 0 1 0 4.8H10.4M10.4 8.6v6.6" fill="none" stroke="#b87400" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.4 8.4a6.4 6.4 0 0 1 3-2.6" fill="none" stroke="#fff6c7" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

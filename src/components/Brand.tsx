import { clsx } from "@/lib/cx";

export function Brand({ className }: { className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-3 font-semibold tracking-[-0.04em]", className)}>
      <svg
        aria-hidden
        viewBox="0 0 44 44"
        className="h-9 w-9 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      >
        <rect x="8.5" y="3.5" width="27" height="37" rx="8" transform="rotate(45 22 22)" />
        <rect x="8.5" y="3.5" width="27" height="37" rx="8" transform="rotate(-45 22 22)" />
        <circle cx="22" cy="22" r="3.1" fill="currentColor" stroke="none" />
      </svg>
      <span>FinAlly</span>
    </span>
  );
}

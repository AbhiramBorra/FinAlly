"use client";

import { clsx } from "@/lib/cx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/* ------------------------------- Button ------------------------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "quiet";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200",
        "disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" && "px-3.5 py-1.5 text-[0.8125rem]",
        size === "md" && "px-5 py-2.5 text-[0.9rem]",
        size === "lg" && "px-7 py-3.5 text-[0.975rem]",
        variant === "primary" &&
          "bg-[var(--color-accent)] text-white shadow-[0_10px_24px_-14px_rgba(18,105,90,0.9)] hover:brightness-110 active:scale-[0.985]",
        variant === "secondary" &&
          "border border-[var(--color-line)] bg-[color-mix(in_srgb,white_78%,transparent)] hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1]",
        variant === "ghost" && "hover:bg-black/[0.045] dark:hover:bg-white/[0.07]",
        variant === "quiet" &&
          "bg-[var(--color-accent-soft)] text-[var(--color-accent)] hover:brightness-[0.97] dark:bg-white/[0.07] dark:text-[#8fd6c4]",
        className,
      )}
    >
      {loading && (
        <span
          aria-hidden
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70"
        />
      )}
      {children}
    </button>
  );
}

/* -------------------------------- Card -------------------------------- */

export function Card({
  children,
  className,
  quiet = false,
}: {
  children: ReactNode;
  className?: string;
  quiet?: boolean;
}) {
  return (
    <div
      className={clsx(
        quiet ? "surface-quiet" : "surface",
        "rounded-[var(--radius-xl2)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* -------------------------------- Badge ------------------------------- */

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "amber" | "rose" | "transparent";
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] font-medium tracking-wide",
        tone === "neutral" &&
          "bg-black/[0.045] text-[var(--color-ink-2)] dark:bg-white/[0.08] dark:text-[#b7bcc4]",
        tone === "accent" &&
          "bg-[var(--color-accent-soft)] text-[var(--color-accent)] dark:bg-[#12695a]/25 dark:text-[#8fd6c4]",
        tone === "transparent" &&
          "bg-transparent text-[var(--color-accent)] dark:text-[#8fd6c4] px-0 py-0 rounded-none shadow-none",
        tone === "amber" &&
          "bg-[var(--color-amber-soft)] text-[var(--color-amber)] dark:bg-[#b06b1f]/20 dark:text-[#e0ac6b]",
        tone === "rose" &&
          "bg-[var(--color-rose-soft)] text-[var(--color-rose)] dark:bg-[#9b3d3d]/20 dark:text-[#e29a9a]",
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------- Meter -------------------------------- */

export function Meter({
  value,
  tone = "accent",
  className,
}: {
  value: number;
  tone?: "accent" | "amber";
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={clsx(
        "h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]",
        className,
      )}
      role="meter"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={clsx(
          "h-full rounded-full transition-[width] duration-700 ease-out",
          tone === "accent" ? "bg-[var(--color-accent)]" : "bg-[var(--color-amber)]",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* ------------------------------ Skeleton ------------------------------ */

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("shimmer rounded-lg", className)} />;
}

/* ------------------------------ Section ------------------------------- */

export function SectionTitle({
  children,
  hint,
  action,
}: {
  children: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-[1.35rem] leading-tight">{children}</h2>
        {hint && <p className="muted-2 mt-1 max-w-prose text-[0.8125rem]">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

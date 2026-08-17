"use client";

import { useEffect, type ReactNode } from "react";
import { clsx } from "@/lib/cx";

/** Slide-over (right) or centred sheet, with escape-to-close and scroll lock. */
export function Overlay({
  open,
  onClose,
  title,
  subtitle,
  children,
  side = "right",
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  side?: "right" | "center";
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-[rgba(20,22,26,0.36)] backdrop-blur-[3px] transition-opacity"
      />

      <div
        className={clsx(
          "relative z-10 flex w-full flex-col",
          side === "right"
            ? "ms-auto h-full animate-[rise_0.32s_cubic-bezier(0.22,1,0.36,1)_both]"
            : "m-auto max-h-[92svh] animate-[rise_0.32s_cubic-bezier(0.22,1,0.36,1)_both] p-4",
          width,
        )}
      >
        <div
          className={clsx(
            "surface flex min-h-0 flex-1 flex-col overflow-hidden",
            side === "right" ? "rounded-s-[var(--radius-xl2)]" : "rounded-[var(--radius-xl2)]",
          )}
          style={{ boxShadow: "var(--shadow-lift)" }}
        >
          <header className="flex items-start justify-between gap-4 border-b px-6 py-5">
            <div className="min-w-0">
              <h2 className="font-display text-[1.3rem] leading-tight">{title}</h2>
              {subtitle && (
                <div className="muted-2 mt-1 text-[0.8rem] leading-relaxed">{subtitle}</div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="muted-2 -mr-2 shrink-0 rounded-full px-2.5 py-1.5 text-[1.1rem] leading-none transition-colors hover:bg-black/[0.05] hover:text-[var(--fg)] dark:hover:bg-white/[0.08]"
            >
              ✕
            </button>
          </header>

          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      </div>
    </div>
  );
}

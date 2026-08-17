"use client";

import type { JourneyStage } from "@/lib/types";
import { clsx } from "@/lib/cx";

export function Journey({ stages }: { stages: JourneyStage[] }) {
  return (
    <ol className="relative">
      {stages.map((stage, i) => {
        const last = i === stages.length - 1;
        return (
          <li key={stage.key} className="relative flex gap-3 pb-4 last:pb-0">
            {!last && (
              <span
                aria-hidden
                className={clsx(
                  "absolute top-5 start-[0.5625rem] h-[calc(100%-0.65rem)] w-px",
                  stage.status === "complete"
                    ? "bg-[var(--color-accent)] opacity-45"
                    : "bg-[var(--color-line)] dark:bg-white/10",
                )}
              />
            )}

            <span
              aria-hidden
              className={clsx(
                "relative z-10 mt-0.5 grid h-[1.125rem] w-[1.125rem] shrink-0 place-items-center rounded-full border-2 transition-colors",
                stage.status === "complete" &&
                  "border-[var(--color-accent)] bg-[var(--color-accent)]",
                stage.status === "current" &&
                  "border-[var(--color-accent)] bg-[var(--bg)] shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-accent)_16%,transparent)]",
                stage.status === "upcoming" &&
                  "border-[var(--color-line)] bg-[var(--bg)] dark:border-white/15",
              )}
            >
              {stage.status === "complete" && (
                <svg viewBox="0 0 12 12" className="h-2 w-2 text-white" fill="none">
                  <path
                    d="M2.5 6.2l2.3 2.3 4.7-5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {stage.status === "current" && (
                <span className="h-1 w-1 rounded-full bg-[var(--color-accent)]" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p
                className={clsx(
                  "text-[0.84rem] leading-snug",
                  stage.status === "upcoming" ? "muted-2" : "font-medium",
                )}
              >
                {stage.label}
              </p>
              <p className="muted-2 mt-0.5 text-[0.7rem] leading-relaxed">{stage.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

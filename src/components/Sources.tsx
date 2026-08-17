"use client";

import type { Source } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { clsx } from "@/lib/cx";

/**
 * Source transparency UI.
 *
 * Three things are non-negotiable: the publisher is always named, the excerpt
 * is always labelled as a summary of the linked official page rather than a
 * quotation, and the freshness of the underlying page is always visible.
 *
 * That last one matters most. A citation that looks authoritative but points
 * at a page nobody has re-checked in months is worse than no citation, because
 * it borrows credibility it hasn't earned. If a claim has no source, the app
 * says so rather than inventing one.
 */

const FRESHNESS_TONE: Record<string, string> = {
  fresh: "text-[var(--color-accent)] dark:text-[#8fd6c4]",
  due: "text-[var(--color-amber)] dark:text-[#e0ac6b]",
  stale: "text-[var(--color-rose)] dark:text-[#e29a9a]",
  unchecked: "muted-2",
  unverifiable: "muted-2",
};

const FRESHNESS_DOT: Record<string, string> = {
  fresh: "bg-[var(--color-accent)]",
  due: "bg-[var(--color-amber)]",
  stale: "bg-[var(--color-rose)]",
  unchecked: "bg-[var(--color-ink-3)]",
  unverifiable: "bg-[var(--color-ink-3)]",
};

function FreshnessTag({ freshness }: { freshness: NonNullable<Source["freshness"]> }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 text-[0.68rem]",
        FRESHNESS_TONE[freshness.state] ?? "muted-2",
      )}
      title={
        freshness.lastCheckedAt
          ? `Last checked ${new Date(freshness.lastCheckedAt).toLocaleString()}`
          : undefined
      }
    >
      <span
        aria-hidden
        className={clsx("h-1.5 w-1.5 rounded-full", FRESHNESS_DOT[freshness.state] ?? "bg-current")}
      />
      {freshness.label}
    </span>
  );
}

export function Sources({ sources, compact = false }: { sources: Source[]; compact?: boolean }) {
  const { t } = useI18n();
  if (sources.length === 0) return null;

  return (
    <details className={compact ? "mt-2" : "mt-4"}>
      <summary className="muted-2 cursor-pointer list-none text-[0.75rem] font-medium transition-colors hover:text-[var(--fg)]">
        <span className="underline decoration-dotted underline-offset-4">{t("dash.whyThis")}</span>
        <span className="ms-2 opacity-70">
          {sources.map((s) => s.publisher.replace(/\s*\(.*\)$/, "")).join(" · ")}
        </span>
      </summary>

      <ul className="mt-3 grid gap-2">
        {sources.map((s) => (
          <li
            key={s.id}
            className="surface-quiet rounded-xl px-3.5 py-3 text-[0.8rem] leading-relaxed"
          >
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">{s.title}</span>
              <span className="muted-2 text-[0.72rem]">{s.publisher}</span>
            </div>
            {s.excerpt && <p className="muted mt-1.5">{s.excerpt}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--color-accent)] underline underline-offset-4 dark:text-[#8fd6c4]"
              >
                {t("dash.viewSource")} ↗
              </a>
              {s.freshness && <FreshnessTag freshness={s.freshness} />}
            </div>
            {s.summarised && (
              <p className="muted-2 mt-1.5 text-[0.68rem]">{t("common.summarisedSource")}</p>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

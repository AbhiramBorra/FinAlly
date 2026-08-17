"use client";

import type { ReadinessDimension } from "@/lib/types";
import { Meter } from "@/components/ui/primitives";
import { useI18n } from "@/lib/i18n";

/**
 * Every number here is explainable: the reasons list is generated from the same
 * checks that produced the score. This is progress on steps the user controls —
 * it is never a creditworthiness prediction.
 */
export function Readiness({
  dimensions,
  overall,
}: {
  dimensions: ReadinessDimension[];
  overall: number;
}) {
  const { t } = useI18n();

  return (
    <div>
      <div className="mb-3 flex items-baseline gap-2.5">
        <span className="font-display text-[2.2rem] leading-none tabular-nums">{overall}%</span>
        <span className="muted-2 text-[0.74rem]">{t("dash.overall")}</span>
      </div>

      <ul className="fin-readiness-grid grid gap-3">
        {dimensions.map((d) => (
          <li key={d.key}>
            <details className="group">
              <summary className="cursor-pointer list-none">
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <span className="text-[0.8rem] leading-tight">{d.label}</span>
                  <span className="muted-2 text-[0.72rem] tabular-nums">{d.score}%</span>
                </div>
                <Meter value={d.score} tone={d.score >= 60 ? "accent" : "amber"} />
              </summary>

              <div className="mt-2.5 ps-0.5">
                {d.reasons.length > 0 ? (
                  <ul className="grid gap-1">
                    {d.reasons.map((r, i) => (
                      <li key={i} className="muted-2 flex gap-2 text-[0.78rem] leading-relaxed">
                        <span aria-hidden className="opacity-50">
                          —
                        </span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-2 text-[0.78rem]">✓</p>
                )}
                {d.nextLever && (
                  <p className="mt-2 text-[0.78rem] text-[var(--color-accent)] dark:text-[#8fd6c4]">
                    → {d.nextLever}
                  </p>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>

      <p className="muted-2 mt-3 text-[0.62rem] leading-snug">{t("dash.readinessNote")}</p>
    </div>
  );
}

"use client";

import { useState } from "react";
import type { FollowUpPlan } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { clsx } from "@/lib/cx";

export type Answer = { path: string; value: unknown };

export function FollowUps({
  plan,
  engine,
  onFinish,
  loading,
}: {
  plan: FollowUpPlan;
  engine: "featherless" | "local";
  onFinish: (answers: Answer[]) => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});

  const set = (path: string, value: unknown) => setAnswers((a) => ({ ...a, [path]: value }));

  const collected = (): Answer[] =>
    Object.entries(answers)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([path, value]) => ({ path, value }));

  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-2xl flex-col justify-center px-6 py-16">
      <div className="rise">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[2.35rem] leading-tight">{t("followup.title")}</h1>
          <Badge tone={engine === "featherless" ? "accent" : "neutral"}>
            {engine === "featherless" ? t("common.poweredByFeatherless") : t("common.offlineEngine")}
          </Badge>
        </div>
        <p className="muted text-[0.95rem] leading-relaxed">{t("followup.subtitle")}</p>

        <div className="mt-7 grid gap-3">
          {plan.questions.map((q) => (
            <Card key={q.id} className="rise p-5">
              <p className="text-[1.05rem] leading-snug font-medium">{q.question}</p>
              <p className="muted-2 mt-1.5 text-[0.8rem] leading-relaxed">
                <span className="font-medium">{t("followup.why")}:</span> {q.rationale}
              </p>

              <div className="mt-4">
                {q.kind === "boolean" && (
                  <div className="flex gap-2">
                    {[true, false].map((option) => (
                      <button
                        key={String(option)}
                        type="button"
                        onClick={() => set(q.path, option)}
                        className={clsx(
                          "rounded-full px-5 py-2 text-[0.9rem] transition-all duration-150",
                          answers[q.path] === option
                            ? "bg-[var(--color-accent)] text-white"
                            : "border border-[var(--color-line)] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]",
                        )}
                      >
                        {option ? t("extract.yes") : t("extract.no")}
                      </button>
                    ))}
                  </div>
                )}

                {q.kind === "choice" && (
                  q.options.length > 12 ? (
                    <select
                      className="field max-w-sm py-2"
                      aria-label={q.question}
                      value={(answers[q.path] as string | undefined) ?? ""}
                      onChange={(event) => set(q.path, event.target.value)}
                    >
                      <option value="" disabled>
                        —
                      </option>
                      {q.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => set(q.path, opt.value)}
                          className={clsx(
                            "rounded-full px-4 py-2 text-[0.875rem] transition-all duration-150",
                            answers[q.path] === opt.value
                              ? "bg-[var(--color-accent)] text-white"
                              : "border border-[var(--color-line)] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )
                )}

                {(q.kind === "number" || q.kind === "text") && (
                  <div className="flex items-center gap-2">
                    {q.unit === "USD" && <span className="muted text-[1rem]">$</span>}
                    <input
                      className="field max-w-xs py-2"
                      type={q.kind === "number" ? "number" : "text"}
                      inputMode={q.kind === "number" ? "decimal" : "text"}
                      value={(answers[q.path] as string | number | undefined) ?? ""}
                      onChange={(e) =>
                        set(
                          q.path,
                          q.kind === "number"
                            ? e.target.value === ""
                              ? null
                              : Number(e.target.value)
                            : e.target.value,
                        )
                      }
                    />
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>

        {plan.skipped.length > 0 && (
          <details className="surface-quiet mt-5 rounded-2xl px-5 py-4">
            <summary className="muted cursor-pointer text-[0.85rem] font-medium">
              {t("followup.skippedTitle")}
            </summary>
            <ul className="mt-3 grid gap-2">
              {plan.skipped.map((s, i) => (
                <li key={i} className="muted-2 text-[0.8rem] leading-relaxed">
                  <span className="text-[var(--fg)] opacity-70">“{s.question}”</span> — {s.reason}
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button size="lg" loading={loading} onClick={() => onFinish(collected())}>
            {loading ? t("followup.building") : t("followup.finish")}
          </Button>
          {!loading && (
            <button
              type="button"
              onClick={() => onFinish([])}
              className="muted-2 text-[0.85rem] underline decoration-dotted underline-offset-4 transition-colors hover:text-[var(--fg)]"
            >
              {t("followup.skip")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

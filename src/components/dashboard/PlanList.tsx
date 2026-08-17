"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import type { Plan, Recommendation, Source } from "@/lib/types";
import { Badge, Card } from "@/components/ui/primitives";
import { Sources } from "@/components/Sources";
import { LessonViewer } from "@/components/learning/LessonViewer";
import { useI18n } from "@/lib/i18n";
import { clsx } from "@/lib/cx";

const CATEGORY_EMOJI: Record<Recommendation["category"], string> = {
  identification: "🪪",
  banking: "🏦",
  credit: "💳",
  remittance: "💸",
  income: "🏧",
  safety: "🛡️",
  knowledge: "📚",
};

export function PlanList({
  plan,
  onAsk,
  onOpenRemittance,
}: {
  plan: Plan;
  onAsk: (prompt: string) => void;
  onOpenRemittance: () => void;
}) {
  const { t } = useI18n();
  const [lessonStep, setLessonStep] = useState<Recommendation | null>(null);
  const sourcesById = new Map<string, Source>(plan.sources.map((s) => [s.id, s]));

  const priorityLabel = (p: Recommendation["priority"]) =>
    p === "high" ? t("dash.priority.high") : p === "medium" ? t("dash.priority.medium") : t("dash.priority.low");

  return (
    <>
      <ol className="grid gap-3">
        {plan.recommendations.map((rec, i) => (
        <li key={rec.id} className="rise" style={{ animationDelay: `${i * 70}ms` }}>
          <Card className="p-5 transition-shadow duration-300 hover:shadow-[var(--shadow-lift)]">
            <div className="flex items-start gap-4">
              <span
                aria-hidden
                className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--color-paper-2)] text-[1.15rem] dark:bg-white/[0.07]"
              >
                {CATEGORY_EMOJI[rec.category]}
              </span>

              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className="muted-2 text-[0.7rem] tabular-nums">{i + 1}</span>
                  <Badge
                    tone={rec.priority === "high" ? "amber" : rec.priority === "medium" ? "accent" : "neutral"}
                  >
                    {priorityLabel(rec.priority)}
                  </Badge>
                </div>

                <h3 className="font-display text-[1.2rem] leading-snug">{rec.title}</h3>
                <p className="muted mt-2 text-[0.9rem] leading-relaxed">{rec.why}</p>

                <div className="mt-3.5 rounded-xl bg-[var(--color-accent-soft)]/70 px-3.5 py-2.5 dark:bg-[#12695a]/15">
                  <p className="text-[0.85rem] leading-relaxed">
                    <span className="muted-2 mr-1.5 text-[0.7rem] tracking-wide uppercase">
                      {t("dash.action")}
                    </span>
                    {rec.action}
                  </p>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLessonStep(rec)}
                    className={clsx(
                      "inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent)] px-3.5 py-1.5 text-[0.8rem] font-medium text-[var(--color-accent)] transition-colors",
                      "hover:bg-[var(--color-accent-soft)] dark:text-[#a8ff46]",
                    )}
                  >
                    <BookOpen aria-hidden className="h-3.5 w-3.5" />
                    {t("learn.button")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      rec.cta.kind === "remittance"
                        ? onOpenRemittance()
                        : onAsk(rec.cta.payload || rec.title)
                    }
                    className={clsx(
                      "rounded-full px-3.5 py-1.5 text-[0.8rem] font-medium transition-colors",
                      "bg-[var(--color-accent)] text-white hover:brightness-110",
                    )}
                  >
                    {rec.cta.kind === "remittance" ? t("dash.compare") : t("dash.openAssistant")}
                  </button>
                </div>

                <Sources
                  sources={rec.sourceIds
                    .map((id) => sourcesById.get(id))
                    .filter((s): s is Source => Boolean(s))}
                  compact
                />
              </div>
            </div>
          </Card>
        </li>
        ))}
      </ol>
      <LessonViewer recommendation={lessonStep} onClose={() => setLessonStep(null)} />
    </>
  );
}

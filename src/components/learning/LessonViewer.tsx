"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Clock3,
  ExternalLink,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/store";
import type { Lesson, Recommendation } from "@/lib/types";
import { clsx } from "@/lib/cx";
import { Overlay } from "@/components/ui/Overlay";
import { Badge, Button, Skeleton } from "@/components/ui/primitives";

type Answers = Record<string, number>;

export function LessonViewer({
  recommendation,
  onClose,
}: {
  recommendation: Recommendation | null;
  onClose: () => void;
}) {
  const { locale } = useI18n();
  return (
    <LessonViewerInstance
      key={`${recommendation?.id ?? "closed"}:${locale}`}
      recommendation={recommendation}
      onClose={onClose}
    />
  );
}

function LessonViewerInstance({
  recommendation,
  onClose,
}: {
  recommendation: Recommendation | null;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [loading, setLoading] = useState(Boolean(recommendation));
  const [error, setError] = useState<string | null>(null);
  const [requestNonce, setRequestNonce] = useState(0);

  useEffect(() => {
    if (!recommendation) return;
    const controller = new AbortController();

    void api<{ lesson: Lesson }>("/api/learn", {
      method: "POST",
      body: JSON.stringify({ recommendationId: recommendation.id }),
      signal: controller.signal,
    })
      .then((response) => setLesson(response.lesson))
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message || t("learn.error"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [recommendation, locale, requestNonce, t]);

  const score = useMemo(() => {
    if (!lesson) return 0;
    return lesson.quiz.reduce(
      (total, question) => total + (answers[question.id] === question.correctOption ? 1 : 0),
      0,
    );
  }, [answers, lesson]);
  const complete = Boolean(lesson && Object.keys(answers).length === lesson.quiz.length);

  return (
    <Overlay
      open={Boolean(recommendation)}
      onClose={onClose}
      title={recommendation?.title ?? t("learn.lessonPlan")}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{t("learn.lessonPlan")}</span>
          {lesson && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock3 aria-hidden className="h-3.5 w-3.5" />
                {t("learn.minutes", { count: lesson.estimatedMinutes })}
              </span>
            </>
          )}
        </span>
      }
      side="center"
      width="max-w-5xl"
    >
      {loading && <LessonLoading label={t("learn.loading")} />}

      {!loading && error && (
        <div className="grid min-h-72 place-items-center px-6 py-12 text-center">
          <div>
            <p className="font-display text-xl">{t("learn.error")}</p>
            <p className="muted mt-2 max-w-md text-sm">{error}</p>
            <Button
              className="mt-5"
              onClick={() => {
                setLesson(null);
                setError(null);
                setLoading(true);
                setRequestNonce((value) => value + 1);
              }}
            >
              <RefreshCw aria-hidden className="h-4 w-4" />
              {t("common.retry")}
            </Button>
          </div>
        </div>
      )}

      {!loading && lesson && (
        <article className="px-5 py-6 sm:px-8 sm:py-8" lang={locale}>
          <div className="rounded-[var(--radius-xl2)] bg-[#1c2a3e] p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap gap-2">
              <Badge tone={lesson.engine === "featherless" ? "accent" : "neutral"}>
                {lesson.engine === "featherless" ? (
                  <Sparkles aria-hidden className="h-3 w-3" />
                ) : (
                  <BookOpen aria-hidden className="h-3 w-3" />
                )}
                {lesson.engine === "featherless" ? t("learn.ai") : t("learn.local")}
              </Badge>
            </div>
            <h2 className="font-display text-[clamp(1.7rem,4vw,2.5rem)] leading-[1.02] tracking-[-0.04em]">
              {lesson.title}
            </h2>
            <p className="muted mt-3 max-w-3xl text-[0.95rem] leading-relaxed">{lesson.summary}</p>
          </div>

          {lesson.languageFallback && (
            <p className="mt-4 rounded-xl bg-[#3b301e] px-4 py-3 text-sm text-[#ffd89a]">
              {t("learn.fallback")}
            </p>
          )}

          <section className="mt-8" aria-labelledby="lesson-objectives">
            <p className="text-[0.72rem] font-medium tracking-[0.16em] text-[var(--color-accent)] uppercase">
              {t("learn.objectives")}
            </p>
            <ul id="lesson-objectives" className="mt-3 grid gap-2 sm:grid-cols-2">
              {lesson.objectives.map((objective) => (
                <li key={objective} className="surface-quiet flex gap-3 rounded-xl px-4 py-3 text-sm leading-relaxed">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-accent)] text-white">
                    <Check aria-hidden className="h-3 w-3" />
                  </span>
                  {objective}
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-9 grid gap-7">
            {lesson.sections.map((section, sectionIndex) => (
              <section key={`${section.title}-${sectionIndex}`} className="border-t pt-7">
                <p className="text-[0.7rem] font-medium tracking-[0.16em] text-[var(--color-accent)] uppercase">
                  {t("learn.section", { count: sectionIndex + 1 })}
                </p>
                <h3 className="mt-1 font-display text-[1.55rem] leading-tight">{section.title}</h3>
                <p className="muted mt-2 max-w-3xl text-[0.92rem] leading-relaxed">{section.introduction}</p>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {section.subsections.map((subsection) => (
                    <div key={subsection.title} className="surface-quiet rounded-2xl p-5">
                      <h4 className="font-display text-lg">{subsection.title}</h4>
                      <p className="muted mt-2 text-[0.88rem] leading-relaxed">{subsection.explanation}</p>
                      {subsection.example && (
                        <div className="mt-4 rounded-xl border-s-2 border-[var(--color-accent)] bg-[#1c2a3e] px-3.5 py-3">
                          <p className="text-[0.68rem] font-medium tracking-wide text-[var(--color-accent)] uppercase">
                            {t("learn.example")}
                          </p>
                          <p className="mt-1 text-[0.82rem] leading-relaxed">{subsection.example}</p>
                        </div>
                      )}
                      <p className="muted-2 mt-4 text-[0.68rem] font-medium tracking-wide uppercase">
                        {t("learn.keyPoints")}
                      </p>
                      <ul className="mt-2 grid gap-1.5">
                        {subsection.keyPoints.map((point) => (
                          <li key={point} className="flex gap-2 text-[0.8rem] leading-relaxed">
                            <span aria-hidden className="text-[var(--color-accent)]">•</span>
                            {point}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <section className="mt-10 border-t pt-8" aria-labelledby="lesson-quiz">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[0.72rem] font-medium tracking-[0.16em] text-[var(--color-accent)] uppercase">
                  {t("learn.quiz")}
                </p>
                <h3 id="lesson-quiz" className="mt-1 font-display text-[1.55rem]">
                  {t("learn.quiz")}
                </h3>
                <p className="muted mt-1 text-sm">{t("learn.quizHint")}</p>
              </div>
              {complete && (
                <Badge tone={score === lesson.quiz.length ? "accent" : "amber"}>
                  {t("learn.score", { score, total: lesson.quiz.length })}
                </Badge>
              )}
            </div>

            <ol className="mt-5 grid gap-4">
              {lesson.quiz.map((question, questionIndex) => {
                const selected = answers[question.id];
                const answered = selected !== undefined;
                const isCorrect = selected === question.correctOption;
                return (
                  <li key={question.id} className="surface-quiet rounded-2xl p-5">
                    <p className="font-medium leading-relaxed">
                      <span className="muted-2 me-2 tabular-nums">{questionIndex + 1}.</span>
                      {question.question}
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, optionIndex) => {
                        const chosen = selected === optionIndex;
                        const correct = answered && question.correctOption === optionIndex;
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() =>
                              setAnswers((current) => ({ ...current, [question.id]: optionIndex }))
                            }
                            className={clsx(
                              "rounded-xl border px-3.5 py-3 text-start text-[0.82rem] leading-relaxed transition-colors",
                              !answered && "hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]/50",
                              chosen && !answered && "border-[var(--color-accent)]",
                              correct && "border-[#a8ff46] bg-[#24351c] text-[#dfffbc]",
                              answered && chosen && !correct && "border-[#ff8e8e] bg-[#3b2222] text-[#ffcece]",
                            )}
                            aria-pressed={chosen}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div
                        className={clsx(
                          "mt-3 rounded-xl px-3.5 py-3 text-[0.82rem] leading-relaxed",
                          isCorrect
                            ? "bg-[#24351c] text-[#dfffbc]"
                            : "bg-[#3b301e] text-[#ffd89a]",
                        )}
                        role="status"
                      >
                        <strong>{isCorrect ? t("learn.correct") : t("learn.incorrect")}.</strong>{" "}
                        {question.explanation}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {complete && (
              <Button variant="secondary" className="mt-4" onClick={() => setAnswers({})}>
                <RefreshCw aria-hidden className="h-4 w-4" />
                {t("learn.tryAgain")}
              </Button>
            )}
          </section>

          <section className="mt-10 border-t pt-8" aria-labelledby="lesson-readings">
            <p className="text-[0.72rem] font-medium tracking-[0.16em] text-[var(--color-accent)] uppercase">
              {t("learn.readings")}
            </p>
            <h3 id="lesson-readings" className="mt-1 font-display text-[1.55rem]">
              {t("learn.readings")}
            </h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {lesson.readings.map((reading) => (
                <li key={reading.id} className="surface-quiet rounded-2xl p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={reading.inSelectedLanguage ? "accent" : "neutral"}>
                      {reading.inSelectedLanguage
                        ? t("learn.selectedLanguage")
                        : t("learn.englishSource")}
                    </Badge>
                    <span className="muted-2 text-[0.7rem]">{reading.publisher}</span>
                  </div>
                  <a
                    href={reading.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-start gap-1.5 font-medium leading-snug text-[var(--color-accent)] hover:underline"
                  >
                    {reading.title}
                    <ExternalLink aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  </a>
                  {reading.note && <p className="muted mt-2 text-[0.75rem] leading-relaxed">{reading.note}</p>}
                </li>
              ))}
            </ul>
          </section>

          <p className="muted-2 mt-8 border-t pt-5 text-[0.7rem] leading-relaxed">
            {t("common.disclaimer")}
          </p>
        </article>
      )}
    </Overlay>
  );
}

function LessonLoading({ label }: { label: string }) {
  return (
    <div className="px-6 py-8" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm font-medium">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-accent)] border-t-transparent" />
        {label}
      </div>
      <Skeleton className="mt-6 h-28 w-full" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
      <Skeleton className="mt-6 h-52 w-full" />
    </div>
  );
}

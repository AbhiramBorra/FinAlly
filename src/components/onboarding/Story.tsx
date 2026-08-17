"use client";

import { useState } from "react";
import { pick } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/primitives";
import { DEMO_NARRATIVE } from "@/lib/demo";

export function Story({
  onSubmit,
  loading,
  error,
  onBack,
}: {
  onSubmit: (text: string) => void;
  loading: boolean;
  error: string | null;
  onBack: () => void;
}) {
  const { t, locale } = useI18n();
  const [text, setText] = useState("");

  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-2xl flex-col justify-center px-6 py-16">
      <div className="rise">
        <button
          type="button"
          onClick={onBack}
          className="muted-2 mb-8 text-[0.8rem] transition-colors hover:text-[var(--fg)]"
        >
          ← {t("common.back")}
        </button>

        <h1 className="font-display text-[2.5rem] leading-[1.08] text-balance sm:text-[2.9rem]">
          {t("tell.title")}
        </h1>
        <p className="muted mt-3 max-w-prose text-[1rem] leading-relaxed">{t("tell.subtitle")}</p>

        <div className="mt-8">
          <label htmlFor="story" className="sr-only">
            {t("tell.title")}
          </label>
          <textarea
            id="story"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("tell.placeholder")}
            rows={8}
            maxLength={4000}
            className="field resize-none text-[1rem] leading-relaxed"
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && text.trim().length >= 8)
                onSubmit(text.trim());
            }}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setText(pick(DEMO_NARRATIVE, locale))}
              className="muted-2 text-[0.8rem] underline decoration-dotted underline-offset-4 transition-colors hover:text-[var(--fg)]"
            >
              {t("tell.example")}
            </button>
            <span className="muted-2 text-[0.75rem] tabular-nums">{text.length}/4000</span>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl bg-[var(--color-rose-soft)] px-4 py-3 text-[0.875rem] text-[var(--color-rose)] dark:bg-[#9b3d3d]/20 dark:text-[#e29a9a]"
          >
            {error}
          </p>
        )}

        <Button
          size="lg"
          className="mt-7 w-full sm:w-auto"
          loading={loading}
          disabled={text.trim().length < 8}
          onClick={() => onSubmit(text.trim())}
        >
          {loading ? t("tell.thinking") : t("tell.submit")}
        </Button>

        <p className="muted-2 mt-8 flex items-start gap-2 text-[0.78rem] leading-relaxed">
          <span aria-hidden>🔒</span>
          <span>{t("tell.privacy")}</span>
        </p>
      </div>
    </div>
  );
}

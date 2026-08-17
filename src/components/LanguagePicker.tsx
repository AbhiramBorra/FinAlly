"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { LOCALES, type Locale } from "@/lib/types";
import { LOCALE_META } from "@/lib/i18n/locales";
import { translationCoverage } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/primitives";
import { clsx } from "@/lib/cx";

/**
 * Language switcher.
 *
 * Ten options is past the point where a plain list works, so it filters — and
 * it matches on the English name too, because someone whose keyboard is set to
 * English may well type "arabic" rather than "العربية".
 *
 * Coverage is shown honestly: a locale whose dictionary is partial says so
 * rather than silently mixing in English.
 */
export function LanguagePicker({
  onChange,
  align = "end",
}: {
  onChange?: (locale: Locale) => void | Promise<void>;
  align?: "start" | "end";
}) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const options = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return LOCALES.filter((code) => {
      if (!q) return true;
      const meta = LOCALE_META[code];
      return (
        meta.label.toLowerCase().includes(q) ||
        meta.english.toLowerCase().includes(q) ||
        code.includes(q)
      );
    });
  }, [filter]);

  const select = async (code: Locale) => {
    setLocale(code);
    setOpen(false);
    setFilter("");
    await onChange?.(code);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <Button
        variant="secondary"
        size="sm"
        className="shrink-0 whitespace-nowrap"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="language-options"
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden>{LOCALE_META[locale].flag}</span>
        <span lang={LOCALE_META[locale].bcp47} dir={LOCALE_META[locale].dir}>
          {LOCALE_META[locale].label}
        </span>
        <ChevronDown
          aria-hidden
          className={clsx("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
        />
      </Button>

      {open && (
        <div
          className={clsx(
            "surface absolute z-50 mt-2 w-64 overflow-hidden rounded-2xl p-1",
            align === "end" ? "end-0" : "start-0",
          )}
          style={{ boxShadow: "var(--shadow-lift)" }}
        >
          <div className="p-1.5">
            <input
              autoFocus
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t("welcome.chooseLanguage")}
              className="field py-1.5 text-[0.85rem]"
              aria-label={t("welcome.chooseLanguage")}
            />
          </div>

          <ul id="language-options" role="listbox" className="thin-scroll max-h-72 overflow-y-auto">
            {options.map((code) => {
              const meta = LOCALE_META[code];
              const coverage = translationCoverage(code);
              const active = code === locale;
              return (
                <li key={code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    lang={meta.bcp47}
                    onClick={() => select(code)}
                    className={clsx(
                      "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-[0.875rem] transition-colors",
                      active
                        ? "bg-[var(--color-accent-soft)] dark:bg-[#12695a]/25"
                        : "hover:bg-black/[0.04] dark:hover:bg-white/[0.07]",
                    )}
                  >
                    <span aria-hidden className="text-[1.05rem]">
                      {meta.flag}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate"
                        dir={meta.dir}
                        style={{ textAlign: meta.dir === "rtl" ? "right" : "left" }}
                      >
                        {meta.label}
                      </span>
                      <span className="muted-2 block truncate text-[0.7rem]">
                        {meta.english}
                        {coverage < 100 && ` · ${coverage}% translated`}
                      </span>
                    </span>
                    {active && (
                      <span aria-hidden className="text-[var(--color-accent)] dark:text-[#8fd6c4]">
                        ✓
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {options.length === 0 && (
              <li className="muted-2 px-3 py-4 text-center text-[0.8rem]">—</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

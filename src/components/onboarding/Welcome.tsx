"use client";

import { Check, ChevronDown } from "lucide-react";
import { LOCALES, type Locale } from "@/lib/types";
import { LOCALE_META } from "@/lib/i18n/locales";
import { useI18n } from "@/lib/i18n";
import { clsx } from "@/lib/cx";

const GREETINGS = [
  { text: "¡BIENVENIDO!", color: "#ffe27a", rotate: "-1deg", size: "2.05rem" },
  { text: "BONJOUR", color: "#68c5ce", rotate: "-3deg", size: "2.4rem" },
  { text: "WILLKOMMEN", color: "#a7a1ad", rotate: "2deg", size: "1.9rem" },
  { text: "欢迎", color: "#efb4b4", rotate: "4deg", size: "2.35rem" },
  { text: "BEM-VINDO", color: "#a8dfe8", rotate: "1deg", size: "1.8rem" },
  { text: "HELLO", color: "#8290a3", rotate: "-1deg", size: "4rem" },
  { text: "स्वागतम्", color: "#62c6ae", rotate: "1deg", size: "2.15rem" },
  { text: "BIENVENUE", color: "#ffb078", rotate: "-2deg", size: "1.85rem" },
  { text: "BENVENUTO", color: "#f0a87e", rotate: "2deg", size: "1.9rem" },
  { text: "SELAMAT DATANG", color: "#67cdb1", rotate: "-2deg", size: "1.3rem" },
];

export function Welcome({ onContinue }: { onContinue: () => void }) {
  const { locale, setLocale, t } = useI18n();
  const active = LOCALE_META[locale];

  return (
    <main className="fin-welcome min-h-[100svh] bg-white text-black">
      <section className="fin-welcome-copy">
        <div className="rise max-w-[36rem]">
          <p className="text-[clamp(3.4rem,5vw,4rem)] font-bold leading-[0.96] tracking-[-0.055em]">
            {t("welcome.title")}!
          </p>
          <p className="mt-6 max-w-[23rem] text-[clamp(1.15rem,2vw,1.45rem)] leading-[1.18] tracking-[-0.025em]">
            {t("app.tagline")}
          </p>

          <div aria-hidden className="fin-greeting-cloud mt-3 flex max-w-[34rem] flex-wrap items-center gap-x-4 gap-y-1">
            {GREETINGS.map((greeting, index) => (
              <span
                key={greeting.text}
                className="rise inline-block font-black leading-none tracking-[-0.06em]"
                style={{
                  color: greeting.color,
                  fontSize: greeting.size,
                  transform: `rotate(${greeting.rotate})`,
                  animationDelay: `${80 + index * 45}ms`,
                }}
              >
                {greeting.text}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="fin-language-panel">
        <div className="rise w-full max-w-[21rem]">
          <p className="mb-3 text-[1.25rem] font-medium tracking-[-0.025em] text-white">
            {t("welcome.chooseLanguage")}
          </p>

          <div className="overflow-hidden rounded-[1rem] bg-white shadow-[0_24px_70px_-28px_rgba(8,35,83,0.65)]">
            <div className="flex h-[3.75rem] items-center gap-3 border-b border-[#e9edf1] px-6">
              <span aria-hidden className="text-[1.25rem]">{active.flag}</span>
              <span className="flex-1 text-[0.9rem] font-medium" lang={active.bcp47} dir={active.dir}>
                {active.label}
              </span>
              <ChevronDown aria-hidden className="h-4 w-4 rotate-180 text-[#a9b1ba]" />
            </div>

            <ul className="thin-scroll max-h-[33rem] overflow-y-auto" aria-label={t("welcome.chooseLanguage")}>
              {LOCALES.map((code: Locale, index) => {
                const meta = LOCALE_META[code];
                const selected = code === locale;
                return (
                  <li key={code} className="border-b border-[#edf0f2] last:border-0">
                    <button
                      type="button"
                      onClick={() => setLocale(code)}
                      aria-pressed={selected}
                      lang={meta.bcp47}
                      className={clsx(
                        "flex w-full items-center gap-3 px-6 py-3 text-start text-[0.9rem] transition-colors",
                        selected ? "bg-[#f4f7fa] font-semibold" : "hover:bg-[#f7f9fb]",
                      )}
                      style={{ animationDelay: `${index * 35}ms` }}
                    >
                      <span aria-hidden className="text-[1.2rem]">{meta.flag}</span>
                      <span className="min-w-0 flex-1 truncate" dir={meta.dir}>
                        {meta.label}
                      </span>
                      {selected && (
                        <span className="grid h-5 w-5 place-items-center rounded-full border border-[#cbd3db]">
                          <Check aria-hidden className="h-3 w-3 text-[#1a63b7]" />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              onClick={onContinue}
              className="m-4 flex w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-full bg-[#111] px-6 py-3.5 text-[0.82rem] font-bold tracking-[0.08em] text-white uppercase transition-transform hover:scale-[1.01] active:scale-[0.985]"
            >
              {t("welcome.continue")} <span aria-hidden>→</span>
            </button>
          </div>

          <p className="mt-4 text-center text-[0.72rem] leading-relaxed text-white/80">
            {t("welcome.disclaimerShort")}
          </p>
        </div>
      </section>
    </main>
  );
}

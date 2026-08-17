"use client";

import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  FileText,
  LayoutDashboard,
  Search,
  Send,
  Settings,
  UserRound,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { SectionTitle } from "@/components/ui/primitives";
import { TopBar } from "./TopBar";
import { Journey } from "./Journey";
import { Readiness } from "./Readiness";
import { CurrencyExchangeCard } from "./CurrencyExchangeCard";
import { FinancialJourneyView } from "./FinancialJourneyView";
import { Assistant } from "@/components/assistant/Assistant";
import { RemittanceOptimizer } from "@/components/remittance/RemittanceOptimizer";
import { DocumentHelper } from "@/components/document/DocumentHelper";
import { monthsInUS } from "@/lib/profile";

export function Dashboard({ onResetDemo }: { onResetDemo: () => Promise<void> }) {
  const { t } = useI18n();
  const { profile, readiness, overall, journey } = useApp();

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [remittanceOpen, setRemittanceOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [seedPrompt, setSeedPrompt] = useState<string | null>(null);
  const [view, setView] = useState<"overview" | "journey">("overview");

  const ask = (prompt: string) => {
    setSeedPrompt(prompt);
    setAssistantOpen(true);
  };

  const navigateTo = (nextView: "overview" | "journey") => {
    setView(nextView);
    window.scrollTo({ top: 0 });
  };

  if (!profile) return null;
  const months = monthsInUS(profile);
  const displayName = profile.employment.occupation ?? "Newcomer";

  return (
    <div className="fin-dashboard min-h-[100svh]">
      <TopBar onOpenDocs={() => setDocsOpen(true)} onResetDemo={onResetDemo} />

      <div className="fin-dashboard-frame">
        <aside className="fin-sidebar">
          <div className="flex items-center gap-3 px-5 py-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[linear-gradient(180deg,#d8f4ff_0_52%,#8caa38_52%)] text-[#18225f]">
              <UserRound aria-hidden className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[0.78rem] text-white/55">{t("dash.greeting")}!</p>
              <p className="truncate text-[0.9rem] font-semibold text-white">{displayName}</p>
            </div>
          </div>

          <label className="mx-5 mb-5 flex items-center gap-2 rounded-full bg-[#272727] px-4 py-2.5 text-white/55">
            <Search aria-hidden className="h-4 w-4" />
            <span className="sr-only">Search</span>
            <input className="min-w-0 flex-1 bg-transparent text-[0.8rem] outline-none placeholder:text-white/45" placeholder="Search" />
          </label>

          <nav aria-label="Dashboard" className="grid gap-1 px-5">
            <button type="button" onClick={() => navigateTo("overview")} className={`fin-nav-item text-start ${view === "overview" ? "fin-nav-active" : ""}`}>
              <LayoutDashboard aria-hidden /> Dashboard
            </button>
            <button type="button" onClick={() => navigateTo("journey")} className="fin-nav-item text-start">
              <BookOpen aria-hidden /> {t("dash.nextSteps")}
            </button>
            <button type="button" onClick={() => navigateTo("journey")} className={`fin-nav-item text-start ${view === "journey" ? "fin-nav-active" : ""}`}>
              <ArrowRight aria-hidden /> {t("dash.journey")}
            </button>
            <button type="button" onClick={() => setRemittanceOpen(true)} className="fin-nav-item text-start">
              <Send aria-hidden /> {t("remit.title")}
            </button>
            <span className="my-3 border-t border-white/70" />
            <button type="button" onClick={() => setDocsOpen(true)} className="fin-nav-item text-start">
              <FileText aria-hidden /> {t("doc.title")}
            </button>
            <button type="button" className="fin-nav-item text-start">
              <UserRound aria-hidden /> {t("dash.profile")}
            </button>
            <button type="button" className="fin-nav-item text-start">
              <Settings aria-hidden /> Settings
            </button>
          </nav>
        </aside>

        {view === "journey" ? (
          <FinancialJourneyView onBack={() => navigateTo("overview")} onAsk={ask} onOpenRemittance={() => setRemittanceOpen(true)} />
        ) : (
        <main className="fin-dashboard-main min-w-0 flex-1 px-5 py-5 pb-24 sm:px-7 lg:px-8" id="overview">
          <header className="mb-3">
            <p className="text-[0.72rem] font-medium tracking-[0.18em] text-white/45 uppercase">
              {profile.countryOfOrigin ? `${profile.countryOfOrigin} → U.S.` : "U.S. newcomer"}
              {months !== null ? ` · ${months} mo` : ""}
            </p>
            <h1 className="mt-1 text-[clamp(2rem,3.4vw,2.65rem)] font-semibold leading-none tracking-[-0.055em] text-white">
              Dashboard Overview
            </h1>
            <p className="mt-1.5 text-[0.86rem] text-white/42">Here’s your financial overview for today.</p>
          </header>

          <section className="fin-overview-grid">
            <div className="fin-dashboard-card">
              <CurrencyExchangeCard onOpen={() => setRemittanceOpen(true)} />
            </div>

            <button type="button" className="fin-dashboard-card text-start" onClick={() => setDocsOpen(true)}>
              <p className="fin-card-eyebrow">{t("doc.title")}</p>
              <p className="mt-2.5 text-[1.65rem] font-semibold leading-none tracking-[-0.045em] text-white">Upload docs</p>
              <p className="mt-3 text-[0.76rem] leading-relaxed text-white/55">{t("doc.subtitle")}</p>
              <span className="fin-card-link mt-4">
                Open helper <ArrowRight aria-hidden />
              </span>
            </button>

            <div className="fin-dashboard-card lg:col-span-2">
              <SectionTitle>{t("dash.readiness")}</SectionTitle>
              <Readiness dimensions={readiness} overall={overall} />
            </div>

            <div id="journey" className="fin-dashboard-card fin-journey-card lg:col-start-3 lg:row-span-2 lg:row-start-1">
              <SectionTitle>{t("dash.journey")}</SectionTitle>
              <Journey stages={journey} />
              <button type="button" onClick={() => navigateTo("journey")} className="fin-card-link mt-4">
                View financial journey roadmap <ArrowRight aria-hidden />
              </button>
            </div>
          </section>
        </main>
        )}
      </div>

      <button type="button" onClick={() => setAssistantOpen(true)} className="fin-assistant-button">
        <span aria-hidden>✦</span> {t("dash.askAnything")}
      </button>

      <Assistant open={assistantOpen} onClose={() => setAssistantOpen(false)} seedPrompt={seedPrompt} onSeedConsumed={() => setSeedPrompt(null)} />
      <RemittanceOptimizer open={remittanceOpen} onClose={() => setRemittanceOpen(false)} />
      <DocumentHelper open={docsOpen} onClose={() => setDocsOpen(false)} />
    </div>
  );
}

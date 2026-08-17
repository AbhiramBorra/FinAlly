"use client";

import { ArrowLeft } from "lucide-react";
import { useApp } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { hasOfflineDomainCopy } from "@/lib/i18n/coverage";
import { monthsInUS } from "@/lib/profile";
import { Badge, Card, SectionTitle, Skeleton } from "@/components/ui/primitives";
import { Sources } from "@/components/Sources";
import { PlanList } from "./PlanList";
import { Journey } from "./Journey";
import { Readiness } from "./Readiness";
import { WhatChanged } from "./WhatChanged";

export function FinancialJourneyView({
  onBack,
  onAsk,
  onOpenRemittance,
}: {
  onBack: () => void;
  onAsk: (prompt: string) => void;
  onOpenRemittance: () => void;
}) {
  const { t, locale } = useI18n();
  const { profile, plan, readiness, overall, journey, events, engine } = useApp();

  if (!profile) return null;
  const months = monthsInUS(profile);

  return (
    <main className="min-w-0 flex-1 px-5 py-7 pb-28 sm:px-8 lg:px-12" id="financial-journey">
      <button type="button" onClick={onBack} className="fin-card-link mb-5 text-white/70">
        <ArrowLeft aria-hidden /> Dashboard overview
      </button>

      <header className="mb-7 max-w-4xl">
        <p className="text-[0.72rem] font-medium tracking-[0.18em] text-[#a8ff46] uppercase">
          {profile.countryOfOrigin ? `${profile.countryOfOrigin} → U.S.` : "U.S. newcomer"}
          {months !== null ? ` · ${months} mo` : ""}
        </p>
        <h1 className="mt-2 text-[clamp(2.35rem,5vw,4rem)] font-semibold leading-[0.96] tracking-[-0.06em] text-white">
          {plan?.headline ?? t("dash.journey")}
        </h1>
        {plan?.situation && <p className="mt-4 max-w-3xl text-[0.95rem] leading-relaxed text-white/58">{plan.situation}</p>}
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(18rem,0.7fr)]">
        <div className="min-w-0">
          <section>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[0.72rem] font-medium tracking-[0.17em] text-[#a8ff46] uppercase">Your roadmap</p>
                <h2 className="mt-1 text-[2rem] font-semibold tracking-[-0.045em] text-white">{t("dash.nextSteps")}</h2>
              </div>
              {plan && (
                <p className="text-[0.75rem] text-white/45">
                  {t("dash.stepCount", { count: plan.recommendations.length })} · {plan.engine === "featherless" ? t("dash.byFeatherless") : t("dash.byRules")}
                </p>
              )}
            </div>

            {plan ? (
              <PlanList plan={plan} onAsk={onAsk} onOpenRemittance={onOpenRemittance} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {[0, 1, 2].map((index) => (
                  <Card key={index} className="p-5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="mt-3 h-6 w-3/4" />
                    <Skeleton className="mt-3 h-3 w-full" />
                  </Card>
                ))}
              </div>
            )}

            {plan && plan.sources.length > 0 && (
              <Card quiet className="mt-5 px-5 py-4">
                <p className="mb-1 text-[0.7rem] font-medium tracking-wide text-white/45 uppercase">{t("dash.sources")}</p>
                <Sources sources={plan.sources} />
              </Card>
            )}
          </section>

          <div className="mt-6">
            <WhatChanged onSubmit={onAsk} />
          </div>

          {events.length > 0 && (
            <section className="mt-7">
              <SectionTitle>{t("dash.events")}</SectionTitle>
              <ul className="grid gap-3 md:grid-cols-2">
                {events.map((event) => (
                  <li key={event.id}>
                    <Card className="h-full px-5 py-4">
                      <p className="font-semibold text-white">✓ {event.title}</p>
                      <p className="mt-1 text-[0.75rem] text-white/45">{new Date(event.detectedAt).toLocaleDateString()}</p>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-6">
          <div className="fin-dashboard-card">
            <SectionTitle>{t("dash.journey")}</SectionTitle>
            <Journey stages={journey} />
          </div>
          <div className="fin-dashboard-card">
            <SectionTitle>{t("dash.readiness")}</SectionTitle>
            <Readiness dimensions={readiness} overall={overall} />
          </div>
          <Card quiet className="px-5 py-5">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="neutral">{t("common.demoMode")}</Badge>
              <Badge tone={engine === "featherless" ? "accent" : "amber"}>
                {engine === "featherless" ? "Featherless Qwen" : "Rule engine"}
              </Badge>
            </div>
            <p className="text-[0.72rem] leading-relaxed text-white/45">
              {engine === "featherless" ? t("common.disclaimer") : t("common.offlineEngineNote")}
            </p>
            {engine !== "featherless" && !hasOfflineDomainCopy(locale) && (
              <p className="mt-2 text-[0.72rem] leading-relaxed text-[#ffd36e]">{t("common.offlineLanguageFallback")}</p>
            )}
          </Card>
        </aside>
      </div>
    </main>
  );
}

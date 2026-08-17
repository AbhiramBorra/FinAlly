"use client";

import { useEffect, useState } from "react";
import { AppProvider, useApp } from "@/lib/store";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { LOCALE_META } from "@/lib/i18n/locales";
import { MarketingAbout, MarketingHome } from "@/components/marketing/Marketing";

export default function Page() {
  return (
    <I18nProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </I18nProvider>
  );
}

function Root() {
  const { ready, onboarded, resetDemo } = useApp();
  const { locale } = useI18n();
  const [entry, setEntry] = useState<"home" | "about" | "app">("home");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    const meta = LOCALE_META[locale];
    document.documentElement.lang = meta.bcp47;
    document.documentElement.dir = meta.dir;
  }, [locale]);

  const startFresh = async () => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    try {
      // Get Started always means a new journey. Clear any seeded or completed
      // profile before entering onboarding so stale demo state cannot skip it.
      await resetDemo("clear", locale);
      setEntry("app");
    } catch {
      setStartError("We couldn’t start a new journey just now. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  const resetToHome = async () => {
    // Navigation is immediate; clearing the stored profile finishes in the
    // background and Get Started also verifies a clean state before onboarding.
    setEntry("home");
    setStartError(null);
    try {
      await resetDemo("clear", locale);
    } catch {
      setStartError("Your dashboard closed, but its saved demo data could not be cleared yet.");
    }
  };

  if (!ready) return <BootScreen />;
  if (entry === "home") {
    return (
      <MarketingHome
        onLearnMore={() => {
          setStartError(null);
          setEntry("about");
        }}
        onGetStarted={startFresh}
        starting={starting}
        startError={startError}
      />
    );
  }
  if (entry === "about") {
    return (
      <MarketingAbout
        onBack={() => {
          setStartError(null);
          setEntry("home");
        }}
        onGetStarted={startFresh}
        starting={starting}
        startError={startError}
      />
    );
  }
  return onboarded ? <Dashboard onResetDemo={resetToHome} /> : <Onboarding />;
}

function BootScreen() {
  return (
    <div className="grid min-h-[100svh] place-items-center">
      <div className="text-center">
        <p className="font-display text-[1.6rem] opacity-80">FinAlly</p>
        <div
          aria-label="Loading"
          className="mx-auto mt-4 h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-accent)] border-t-transparent"
        />
      </div>
    </div>
  );
}

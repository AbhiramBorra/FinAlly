"use client";

import { useState } from "react";
import type {
  ExtractedFact,
  FinancialProfile,
  FollowUpPlan,
  JourneyStage,
  Plan,
  ReadinessDimension,
} from "@/lib/types";
import { api, useApp } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { Welcome } from "./Welcome";
import { Story } from "./Story";
import { Confirm } from "./Confirm";
import { FollowUps, type Answer } from "./FollowUps";

type Step = "welcome" | "story" | "confirm" | "followups";

/**
 * Onboarding orchestrator.
 *
 * The loop the whole product is built around, in miniature:
 *   natural language → structured state → what's missing → only the questions
 *   that would change the plan → a plan.
 */
export function Onboarding() {
  const { locale, setLocale } = useI18n();
  const { patch, setLocaleRemote } = useApp();

  const [step, setStep] = useState<Step>("welcome");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<FinancialProfile | null>(null);
  const [facts, setFacts] = useState<ExtractedFact[]>([]);
  const [extractEngine, setExtractEngine] = useState<"featherless" | "local">("local");
  const [followUps, setFollowUps] = useState<FollowUpPlan | null>(null);
  const [followEngine, setFollowEngine] = useState<"featherless" | "local">("local");

  const startStory = async () => {
    setLocale(locale);
    try {
      await setLocaleRemote(locale);
    } catch {
      /* non-fatal: language still applies locally */
    }
    setStep("story");
  };

  const submitStory = async (text: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{
        profile: FinancialProfile;
        facts: ExtractedFact[];
        engine: "featherless" | "local";
      }>("/api/onboarding/extract", {
        method: "POST",
        body: JSON.stringify({ text, locale }),
      });
      setProfile(data.profile);
      setFacts(data.facts);
      setExtractEngine(data.engine);
      setStep("confirm");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const confirmProfile = async (confirmed: FinancialProfile) => {
    setProfile(confirmed);
    setLoading(true);
    setError(null);
    try {
      const data = await api<FollowUpPlan & { engine: "featherless" | "local" }>(
        "/api/onboarding/followups",
        { method: "POST", body: JSON.stringify({ profile: confirmed, locale }) },
      );
      setFollowEngine(data.engine);
      if (data.questions.length === 0) {
        await complete(confirmed, []);
        return;
      }
      setFollowUps({ questions: data.questions, skipped: data.skipped });
      setStep("followups");
    } catch (e) {
      setError((e as Error).message);
      // A follow-up failure must not strand the user — go straight to the plan.
      await complete(confirmed, []);
    } finally {
      setLoading(false);
    }
  };

  const complete = async (base: FinancialProfile, answers: Answer[]) => {
    setLoading(true);
    try {
      const data = await api<{
        profile: FinancialProfile;
        plan: Plan;
        readiness: ReadinessDimension[];
        overall: number;
        journey: JourneyStage[];
      }>("/api/onboarding/complete", {
        method: "POST",
        body: JSON.stringify({ profile: base, locale, answers }),
      });
      patch({
        ready: true,
        onboarded: true,
        profile: data.profile,
        plan: data.plan,
        readiness: data.readiness,
        overall: data.overall,
        journey: data.journey,
        events: [],
      });
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  };

  if (step === "welcome") return <Welcome onContinue={startStory} />;

  if (step === "story")
    return (
      <Story
        onSubmit={submitStory}
        loading={loading}
        error={error}
        onBack={() => setStep("welcome")}
      />
    );

  if (step === "confirm" && profile)
    return (
      <Confirm
        profile={profile}
        facts={facts}
        engine={extractEngine}
        loading={loading}
        onConfirm={confirmProfile}
        onBack={() => setStep("story")}
      />
    );

  if (step === "followups" && followUps && profile)
    return (
      <FollowUps
        plan={followUps}
        engine={followEngine}
        loading={loading}
        onFinish={(answers) => complete(profile, answers)}
      />
    );

  return null;
}

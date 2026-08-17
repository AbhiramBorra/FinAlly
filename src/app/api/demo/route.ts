import { generatePlan } from "@/lib/ai/plan";
import { DEMO_EVENT_NARRATIVE, DEMO_LABEL, DEMO_NARRATIVE, demoProfile } from "@/lib/demo";
import { ensureUser, resetUser, savePlan, saveProfile, setOnboarded } from "@/lib/db/repo";
import { computeJourney, computeReadiness, overallReadiness } from "@/lib/readiness";
import { localeFrom, safeHandler, userIdFrom } from "@/lib/session";
import { featherlessEnabled } from "@/lib/ai/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  return Response.json({
    ok: true,
    label: DEMO_LABEL,
    narrative: DEMO_NARRATIVE,
    eventNarrative: DEMO_EVENT_NARRATIVE,
    engine: featherlessEnabled() ? "featherless" : "local",
  });
}

/**
 * mode "clear" → wipe back to a brand-new user (the honest cold start).
 * mode "seed"  → jump straight to the onboarded demo persona.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { mode?: string; locale?: string } | null;
  const mode = body?.mode === "seed" ? "seed" : "clear";

  return safeHandler(async () => {
    const id = userIdFrom(req);
    const locale = localeFrom(body?.locale);
    resetUser(id);
    ensureUser(id, locale);

    if (mode === "clear") return { mode, onboarded: false };

    const profile = { ...demoProfile(), preferredLanguage: locale };
    saveProfile(id, profile);
    const plan = await generatePlan(profile, locale);
    savePlan(id, plan);
    setOnboarded(id, true);
    const readiness = computeReadiness(profile, locale);
    return {
      mode,
      onboarded: true,
      profile,
      plan,
      readiness,
      overall: overallReadiness(readiness),
      journey: computeJourney(profile, locale),
    };
  }, "demo.reset");
}

import { FinancialProfileSchema } from "@/lib/types";
import { generatePlan } from "@/lib/ai/plan";
import { normaliseRemittanceCountry } from "@/lib/ai/events";
import { ensureUser, savePlan, saveProfile, setOnboarded } from "@/lib/db/repo";
import { computeJourney, computeReadiness, overallReadiness } from "@/lib/readiness";
import { isWritablePath, setPath } from "@/lib/profile";
import { jsonError, localeFrom, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    profile?: unknown;
    locale?: string;
    answers?: Array<{ path: string; value: unknown }>;
  } | null;

  const parsed = FinancialProfileSchema.safeParse(body?.profile);
  if (!parsed.success) return jsonError("A valid profile is required.", 422);

  return safeHandler(async () => {
    const id = userIdFrom(req);
    const locale = localeFrom(body?.locale, parsed.data.preferredLanguage);
    ensureUser(id, locale);

    let profile = { ...parsed.data, preferredLanguage: locale };
    for (const answer of body?.answers ?? []) {
      if (!isWritablePath(answer.path)) continue;
      if (answer.value === null || answer.value === undefined || answer.value === "") continue;
      profile = setPath(profile, answer.path, answer.value);
    }
    profile = normaliseRemittanceCountry(FinancialProfileSchema.parse(profile));

    saveProfile(id, profile);
    const plan = await generatePlan(profile, locale);
    savePlan(id, plan);
    setOnboarded(id, true);

    const readiness = computeReadiness(profile, locale);
    return {
      profile,
      plan,
      readiness,
      overall: overallReadiness(readiness),
      journey: computeJourney(profile, locale),
    };
  }, "onboarding.complete");
}

import { generatePlan } from "@/lib/ai/plan";
import { ensureUser, savePlan } from "@/lib/db/repo";
import { computeJourney, computeReadiness, overallReadiness } from "@/lib/readiness";
import { requestLocale, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  return safeHandler(async () => {
    const id = userIdFrom(req);
    const user = ensureUser(id);
    const locale = requestLocale(req, user.profile.preferredLanguage);
    const plan = await generatePlan(user.profile, locale);
    savePlan(id, plan);
    const readiness = computeReadiness(user.profile, locale);
    return {
      plan,
      readiness,
      overall: overallReadiness(readiness),
      journey: computeJourney(user.profile, locale),
    };
  }, "plan.regenerate");
}

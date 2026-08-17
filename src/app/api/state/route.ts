import { FinancialProfileSchema } from "@/lib/types";
import { ensureUser, listEvents, saveProfile, setLocale } from "@/lib/db/repo";
import { computeJourney, computeReadiness, overallReadiness } from "@/lib/readiness";
import { localeFrom, requestLocale, safeHandler, userIdFrom } from "@/lib/session";
import { featherlessEnabled } from "@/lib/ai/client";
import { normaliseRemittanceCountry } from "@/lib/ai/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return safeHandler(async () => {
    const id = userIdFrom(req);
    const user = ensureUser(id);
    const locale = requestLocale(req, user.profile.preferredLanguage);
    const readiness = computeReadiness(user.profile, locale);
    return {
      userId: id,
      onboarded: user.onboarded,
      locale: user.locale,
      profile: user.profile,
      plan: user.plan,
      events: listEvents(id, 10),
      readiness,
      overall: overallReadiness(readiness),
      journey: computeJourney(user.profile, locale),
      engine: featherlessEnabled() ? "featherless" : "local",
    };
  }, "state.get");
}

export async function PATCH(req: Request) {
  return safeHandler(async () => {
    const id = userIdFrom(req);
    const body = (await req.json()) as { profile?: unknown; locale?: unknown };
    ensureUser(id);

    if (body.locale !== undefined) setLocale(id, localeFrom(body.locale));

    if (body.profile !== undefined) {
      const parsed = FinancialProfileSchema.safeParse(body.profile);
      if (!parsed.success) throw new Error("invalid profile payload");
      const profile = normaliseRemittanceCountry(parsed.data);
      saveProfile(id, profile);
      const readiness = computeReadiness(profile, profile.preferredLanguage);
      return {
        profile,
        readiness,
        overall: overallReadiness(readiness),
        journey: computeJourney(profile, profile.preferredLanguage),
      };
    }

    const user = ensureUser(id);
    return { profile: user.profile };
  }, "state.patch");
}

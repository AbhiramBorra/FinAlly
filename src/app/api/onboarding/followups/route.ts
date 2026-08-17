import { FinancialProfileSchema } from "@/lib/types";
import { planFollowUps } from "@/lib/ai/followup";
import { jsonError, localeFrom, safeHandler, userIdFrom } from "@/lib/session";
import { ensureUser } from "@/lib/db/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { profile?: unknown; locale?: string } | null;
  const parsed = FinancialProfileSchema.safeParse(body?.profile);
  if (!parsed.success) return jsonError("A valid profile is required.", 422);

  return safeHandler(async () => {
    ensureUser(userIdFrom(req));
    const locale = localeFrom(body?.locale, parsed.data.preferredLanguage);
    const { plan, engine } = await planFollowUps(parsed.data, locale);
    return { ...plan, engine };
  }, "onboarding.followups");
}

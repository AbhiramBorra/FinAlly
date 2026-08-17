import { generateLesson } from "@/lib/ai/lesson";
import { ensureUser } from "@/lib/db/repo";
import { jsonError, requestLocale, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    recommendationId?: unknown;
  } | null;
  const recommendationId =
    typeof body?.recommendationId === "string" ? body.recommendationId.trim() : "";

  if (!recommendationId || recommendationId.length > 100) {
    return jsonError("Choose a roadmap step to learn about.", 422);
  }

  const user = ensureUser(userIdFrom(req));
  if (!user.plan) {
    return jsonError("Build your financial roadmap before opening a lesson.", 409);
  }

  const recommendation = user.plan.recommendations.find(
    (item) => item.id === recommendationId,
  );
  if (!recommendation) {
    return jsonError("That roadmap step is no longer active. Refresh your plan and try again.", 404);
  }

  const locale = requestLocale(req, user.profile.preferredLanguage);
  return safeHandler(async () => {
    const lesson = await generateLesson(recommendation, locale);
    return { lesson };
  }, "lesson.generate");
}

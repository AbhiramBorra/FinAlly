import { emptyProfile } from "@/lib/types";
import { extractProfile } from "@/lib/ai/extract";
import { ensureUser } from "@/lib/db/repo";
import { jsonError, localeFrom, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: string; locale?: string } | null;
  const text = body?.text?.trim();
  if (!text || text.length < 8)
    return jsonError("Please tell me a little more about your situation.", 422);
  if (text.length > 6000) return jsonError("That's a bit long — could you summarise it?", 422);

  return safeHandler(async () => {
    const id = userIdFrom(req);
    const locale = localeFrom(body?.locale);
    const user = ensureUser(id, locale);
    const base = user.profile ?? emptyProfile(locale);
    const { result, engine } = await extractProfile(text, { ...base, preferredLanguage: locale }, locale);
    return { ...result, engine };
  }, "onboarding.extract");
}

import { runAgent } from "@/lib/ai/agent";
import { generatePlan } from "@/lib/ai/plan";
import {
  addEvent,
  addMessage,
  ensureUser,
  listMessages,
  savePlan,
  saveProfile,
} from "@/lib/db/repo";
import { computeJourney, computeReadiness, overallReadiness } from "@/lib/readiness";
import { jsonError, requestLocale, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  return safeHandler(async () => {
    const id = userIdFrom(req);
    ensureUser(id);
    return { messages: listMessages(id, 40) };
  }, "agent.history");
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { message?: string } | null;
  const message = body?.message?.trim();
  if (!message) return jsonError("Please type a message.", 422);
  if (message.length > 4000) return jsonError("That message is a little long.", 422);

  return safeHandler(async () => {
    const id = userIdFrom(req);
    const user = ensureUser(id);
    const locale = requestLocale(req, user.profile.preferredLanguage);

    const history = listMessages(id, 12).map((m) => ({ role: m.role, content: m.content }));
    addMessage(id, "user", message);

    const { reply, profile } = await runAgent({ message, profile: user.profile, locale, history });

    let plan = user.plan;
    if (reply.profileUpdated) {
      saveProfile(id, profile);
      for (const event of reply.events) addEvent(id, event);
      // The plan must move when the state moves — that is the product.
      plan = await generatePlan(profile, locale);
      savePlan(id, plan);
    }

    addMessage(id, "assistant", reply.text, {
      engine: reply.engine,
      sources: reply.sources,
      steps: reply.steps,
      events: reply.events,
    });

    const readiness = computeReadiness(profile, locale);
    return {
      reply,
      profile,
      plan,
      readiness,
      overall: overallReadiness(readiness),
      journey: computeJourney(profile, locale),
    };
  }, "agent.post");
}

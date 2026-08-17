import { RemittanceConstraintsSchema } from "@/lib/types";
import { compareProviders } from "@/lib/remittance/optimizer";
import { WiseComparisonUnavailable } from "@/lib/remittance/wise";
import { explainComparison, parseRemittanceRequest } from "@/lib/ai/remittance";
import { CORRIDORS, findCorridor } from "@/lib/remittance/corridors";
import { ensureUser } from "@/lib/db/repo";
import { jsonError, requestLocale, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  return Response.json({
    ok: true,
    corridors: CORRIDORS.map((c) => ({
      country: c.country,
      currency: c.currency,
      symbol: c.symbol,
      flag: c.flag,
      payouts: c.payouts,
    })),
  });
}

/**
 * Three modes:
 *  - { constraints }        → structured comparison
 *  - { text }               → natural language → constraints → comparison
 *  - { ...,  explain: true} → also produce the AI tradeoff explanation
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    constraints?: unknown;
    text?: string;
    explain?: boolean;
  } | null;
  if (!body) return jsonError("Invalid request.", 422);

  try {
    const id = userIdFrom(req);
    const user = ensureUser(id);
    const locale = requestLocale(req, user.profile.preferredLanguage);

    let constraints;
    let interpretation: string | null = null;
    let parseEngine: "featherless" | "local" | null = null;

    if (typeof body.text === "string" && body.text.trim().length > 3) {
      const parsed = await parseRemittanceRequest(body.text.trim(), user.profile, locale);
      constraints = parsed.constraints;
      interpretation = parsed.interpretation;
      parseEngine = parsed.engine;
    } else {
      const result = RemittanceConstraintsSchema.safeParse(body.constraints);
      if (!result.success) throw new Error("invalid constraints");
      const corridor = findCorridor(result.data.destinationCountry);
      if (!corridor)
        return jsonError("This destination is not supported yet.", 422, {
          code: "unsupported_corridor",
          supported: CORRIDORS.map((c) => c.country),
        });
      constraints = { ...result.data, destinationCurrency: corridor.currency };
    }

    const comparison = await compareProviders(constraints);

    let explanation: { text: string; engine: "featherless" | "local" } | null = null;
    if (body.explain) explanation = await explainComparison(comparison, locale);

    return Response.json({
      ok: true,
      comparison,
      interpretation,
      parseEngine,
      explanation,
    });
  } catch (error) {
    if (error instanceof WiseComparisonUnavailable) {
      return jsonError(error.message, 502, {
        code: "wise_comparison_unavailable",
      });
    }
    console.error("[remittance.post]", error);
    return jsonError(
      "We couldn't compare providers just now. Nothing was lost — please try again.",
      500,
      { context: "remittance.post" },
    );
  }
}

import { languageName } from "@/lib/i18n/locales";
import { pick, type Localized } from "@/lib/types";
import {
  PlanSchema,
  type FinancialProfile,
  type Locale,
  type Plan,
  type Recommendation,
} from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";
import { candidateToRecommendation, priorityByRank, scoreCandidates } from "@/lib/plan/rules";
import { monthsInUS, profileForPrompt, tenureStage } from "@/lib/profile";
import { chunksForSource, sourceById, sourcesByIds } from "@/lib/rag";


const HEADLINE: Localized<string> = {
  en: "Your Financial Landing Plan",
  hi: "आपकी वित्तीय लैंडिंग योजना",
  es: "Tu Plan de Aterrizaje Financiero",
};

/* ------------------------------------------------------------------ *
 * Offline situation summary
 * ------------------------------------------------------------------ */

function localSituation(p: FinancialProfile, locale: Locale): string {
  const months = monthsInUS(p);
  const stage = tenureStage(p);
  const bits: string[] = [];
  // "Access and safety come first" is only true while access is still missing.
  // Once they have a bank account and an ID, saying it contradicts the plan.
  const stillEstablishingAccess =
    (stage === "arriving" || stage === "settling") &&
    (p.banking.hasUSBankAccount !== true ||
      (p.identification.hasSSN !== true && p.identification.hasITIN !== true));

  const en = () => {
    const where = p.countryOfOrigin ? `You arrived from ${p.countryOfOrigin}` : "You're getting started";
    const time =
      months === null
        ? ""
        : months < 1
          ? " within the last month"
          : ` about ${months} month${months === 1 ? "" : "s"} ago`;
    bits.push(`${where}${time}.`);
    if (p.employment.status === "employed" && p.employment.monthlyIncomeUsd)
      bits.push(
        `You're working${p.employment.occupation ? ` as a ${p.employment.occupation.toLowerCase()}` : ""} with about $${p.employment.monthlyIncomeUsd.toLocaleString()} coming in each month.`,
      );
    const missing: string[] = [];
    if (p.identification.hasSSN === false && p.identification.hasITIN !== true) missing.push("an SSN");
    if (p.banking.hasUSBankAccount === false) missing.push("a U.S. bank account");
    if (p.credit.hasUSCreditHistory === false) missing.push("U.S. credit history");
    if (missing.length)
      bits.push(
        `You don't yet have ${missing.join(", ")} — that's normal at this stage and none of it is permanent.`,
      );
    if (p.remittance.sendsMoneyHome && p.remittance.monthlyAmountUsd && p.remittance.destinationCountry)
      bits.push(
        `You send about $${p.remittance.monthlyAmountUsd.toLocaleString()} a month to ${p.remittance.destinationCountry}, so transfer costs are worth getting right.`,
      );
    if (stillEstablishingAccess)
      bits.push("The priority right now is access and safety, not credit.");
    return bits.join(" ");
  };

  const hi = () => {
    const where = p.countryOfOrigin ? `आप ${p.countryOfOrigin} से आए हैं` : "आपकी शुरुआत हो रही है";
    const time =
      months === null ? "" : months < 1 ? ", पिछले एक महीने के भीतर" : `, लगभग ${months} महीने पहले`;
    bits.push(`${where}${time}।`);
    if (p.employment.status === "employed" && p.employment.monthlyIncomeUsd)
      bits.push(
        `आप काम कर रहे हैं${p.employment.occupation ? ` (${p.employment.occupation})` : ""} और हर महीने लगभग $${p.employment.monthlyIncomeUsd.toLocaleString()} आ रहे हैं।`,
      );
    const missing: string[] = [];
    if (p.identification.hasSSN === false && p.identification.hasITIN !== true) missing.push("SSN");
    if (p.banking.hasUSBankAccount === false) missing.push("अमेरिकी बैंक खाता");
    if (p.credit.hasUSCreditHistory === false) missing.push("अमेरिकी credit history");
    if (missing.length)
      bits.push(`अभी आपके पास ${missing.join(", ")} नहीं है — इस चरण पर यह सामान्य है और स्थायी नहीं है।`);
    if (p.remittance.sendsMoneyHome && p.remittance.monthlyAmountUsd && p.remittance.destinationCountry)
      bits.push(
        `आप हर महीने लगभग $${p.remittance.monthlyAmountUsd.toLocaleString()} ${p.remittance.destinationCountry} भेजते हैं, इसलिए ट्रांसफ़र की लागत सही करना ज़रूरी है।`,
      );
    if (stillEstablishingAccess)
      bits.push("अभी प्राथमिकता पहुँच और सुरक्षा है, credit नहीं।");
    return bits.join(" ");
  };

  const es = () => {
    const where = p.countryOfOrigin ? `Llegaste desde ${p.countryOfOrigin}` : "Estás empezando";
    const time =
      months === null
        ? ""
        : months < 1
          ? " en el último mes"
          : ` hace unos ${months} mes${months === 1 ? "" : "es"}`;
    bits.push(`${where}${time}.`);
    if (p.employment.status === "employed" && p.employment.monthlyIncomeUsd)
      bits.push(
        `Estás trabajando${p.employment.occupation ? ` como ${p.employment.occupation.toLowerCase()}` : ""} con unos $${p.employment.monthlyIncomeUsd.toLocaleString()} al mes.`,
      );
    const missing: string[] = [];
    if (p.identification.hasSSN === false && p.identification.hasITIN !== true) missing.push("un SSN");
    if (p.banking.hasUSBankAccount === false) missing.push("una cuenta bancaria en EE. UU.");
    if (p.credit.hasUSCreditHistory === false) missing.push("historial crediticio en EE. UU.");
    if (missing.length)
      bits.push(`Todavía no tienes ${missing.join(", ")} — es normal en esta etapa y no es permanente.`);
    if (p.remittance.sendsMoneyHome && p.remittance.monthlyAmountUsd && p.remittance.destinationCountry)
      bits.push(
        `Envías unos $${p.remittance.monthlyAmountUsd.toLocaleString()} al mes a ${p.remittance.destinationCountry}, así que vale la pena optimizar el costo de las transferencias.`,
      );
    if (stillEstablishingAccess)
      bits.push("La prioridad ahora es el acceso y la seguridad, no el crédito.");
    return bits.join(" ");
  };

  return pick({ en, hi, es }, locale)();
}

export function generatePlanLocally(profile: FinancialProfile, locale: Locale): Plan {
  const candidates = scoreCandidates(profile).slice(0, 5);
  const recommendations = candidates.map((c, i) => candidateToRecommendation(c, locale, i));
  const sourceIds = [...new Set(recommendations.flatMap((r) => r.sourceIds))];
  return PlanSchema.parse({
    headline: pick(HEADLINE, locale),
    situation: localSituation(profile, locale),
    recommendations,
    sources: sourcesByIds(sourceIds),
    generatedAt: new Date().toISOString(),
    engine: "local",
  });
}

/* ------------------------------------------------------------------ *
 * Featherless Qwen path
 * ------------------------------------------------------------------ */

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["situation", "recommendations"],
  properties: {
    situation: { type: "string" },
    recommendations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "title", "why", "action", "priority"],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          why: { type: "string" },
          action: { type: "string" },
          priority: { type: "string", enum: ["high", "medium", "low"] },
        },
      },
    },
  },
} as const;

export async function generatePlan(
  profile: FinancialProfile,
  locale: Locale,
): Promise<Plan> {
  const scored = scoreCandidates(profile).slice(0, 7);
  if (scored.length === 0) return generatePlanLocally(profile, locale);

  if (featherlessEnabled()) {
    try {
      const catalogue = scored.map((c) => ({
        id: c.rule.id,
        category: c.rule.category,
        relevanceScore: c.score,
        englishTitle: c.rule.title.en,
        englishWhy: c.rule.why.en,
        englishAction: c.rule.action.en,
        groundedIn: c.rule.sourceIds.flatMap((id) => {
          const source = sourceById(id);
          if (!source) return [];
          return chunksForSource(id).map((chunk) => ({
            publisher: source.publisher,
            title: source.title,
            heading: chunk.heading,
            summary: chunk.body,
          }));
        }),
      }));

      const out = await structured<{
        situation: string;
        recommendations: Array<{
          id: string;
          title: string;
          why: string;
          action: string;
          priority: "high" | "medium" | "low";
        }>;
      }>({
        system: `You are the planning component of a financial companion for newcomers to the United States.

You are given a candidate action library that has already been filtered against the person's actual situation and grounded in official sources. Your job:
1. Choose the 3–5 that matter MOST right now and order them. Do not invent new actions and do not use an id that is not in the library.
2. Rewrite each title, "why" and "action" so they speak to THIS person, using their real numbers and circumstances. The "why" must reference something specific about them, not generic advice.
3. Write a short "situation" paragraph (2–4 sentences) summarising where they stand. Warm, calm, never patronising. Never imply their situation is a problem with them.

Hard rules:
- Write everything in ${languageName(locale)}. Keep established English financial terms (SSN, ITIN, ACH, APR, APY, credit utilization, direct deposit) in English, then explain them naturally in ${languageName(locale)} on first use.
- Only state facts supported by the "groundedIn" summaries. Where requirements vary by institution, say they vary — never claim a specific bank requires or accepts something.
- No legal, immigration, or tax determinations. No investment advice.
- Never ask for or reference sensitive numbers.
- Do not promise outcomes ("this will get you approved"). Describe steps, not guarantees.`,
        prompt: `Person's current financial state:
${profileForPrompt(profile)}

Candidate action library (pre-filtered and pre-scored for this person):
${JSON.stringify(catalogue, null, 2)}`,
        jsonSchema: PLAN_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 6000,
        parse: (v) =>
          v as {
            situation: string;
            recommendations: Array<{
              id: string;
              title: string;
              why: string;
              action: string;
              priority: "high" | "medium" | "low";
            }>;
          },
      });

      const byId = new Map(scored.map((c) => [c.rule.id, c]));
      const chosen = out.recommendations.filter((r) => byId.has(r.id)).slice(0, 5);
      // If the model marked everything the same, its ordering is the real
      // signal — surface that instead of a flat wall of "high".
      const flat = chosen.length > 2 && new Set(chosen.map((r) => r.priority)).size === 1;

      const recommendations: Recommendation[] = chosen.map((r, i) => {
          const c = byId.get(r.id)!;
          return {
            id: r.id,
            title: r.title || pick(c.rule.title, locale),
            priority: flat || !r.priority ? priorityByRank(i, c.score) : r.priority,
            why: r.why || pick(c.rule.why, locale),
            action: r.action || pick(c.rule.action, locale),
            category: c.rule.category,
            sourceIds: c.rule.sourceIds,
            cta: c.rule.cta,
          };
        });

      if (recommendations.length >= 2) {
        return PlanSchema.parse({
          headline: pick(HEADLINE, locale),
          situation: out.situation || localSituation(profile, locale),
          recommendations,
          sources: sourcesByIds([...new Set(recommendations.flatMap((r) => r.sourceIds))]),
          generatedAt: new Date().toISOString(),
          engine: "featherless",
        });
      }
    } catch (err) {
      if (!(err instanceof LLMUnavailable)) console.warn("[plan] falling back to local:", err);
    }
  }

  return generatePlanLocally(profile, locale);
}

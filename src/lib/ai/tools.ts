import type { AgentToolDef } from "./client";
import { pick, type FinancialProfile, type Locale, type Source } from "@/lib/types";
import {
  CONCEPTS,
  findConcept,
  retrieveHybrid,
  toSource,
  type FinancialTopic,
} from "@/lib/rag";
import { compareProviders } from "@/lib/remittance/optimizer";
import { CORRIDORS, findCorridor } from "@/lib/remittance/corridors";
import { isWritablePath, profileForPrompt, setPath } from "@/lib/profile";
import { scoreCandidates } from "@/lib/plan/rules";
import { computeReadiness } from "@/lib/readiness";
import type { RemittanceConstraints } from "@/lib/types";

/**
 * Tool registry for the agent.
 *
 * Tools are the only way the agent touches data: it cannot state a fee, a
 * rate, or a source it did not retrieve, and it cannot mutate the profile
 * except through `update_user_financial_state` (which validates paths).
 */

export type AgentContext = {
  profile: FinancialProfile;
  locale: Locale;
  /** Sources the agent actually retrieved during this turn. */
  citedSources: Map<string, Source>;
  /** Profile mutations proposed by the agent during this turn. */
  profileDirty: boolean;
  lastComparison: Awaited<ReturnType<typeof compareProviders>> | null;
};

export const newContext = (profile: FinancialProfile, locale: Locale): AgentContext => ({
  profile,
  locale,
  citedSources: new Map(),
  profileDirty: false,
  lastComparison: null,
});

export function buildTools(ctx: AgentContext): AgentToolDef[] {
  return [
    {
      name: "search_financial_knowledge",
      description:
        "Hybrid search over the approved library of official U.S. consumer-finance guidance (CFPB, IRS, SSA, FDIC, NCUA, USCIS). Use this before making ANY factual claim about how U.S. banking, credit, identification or transfers work. Queries may be in any language. Returns summarised passages plus the publisher, canonical URL and the freshness of that source.",
      input_schema: {
        type: "object",
        properties: {
          query: { type: "string", description: "What you need to know. Any language." },
          topics: {
            type: "array",
            description:
              "Optional filter: banking, identification, ssn, itin, credit, credit-report, secured-credit, remittance, fraud, consumer-protection, fees, direct-deposit.",
            items: { type: "string" },
          },
          limit: { type: "integer", description: "How many passages (1-4). Default 3." },
        },
        required: ["query"],
      },
      label: (i) => `Searching official guidance for "${String(i.query).slice(0, 60)}"`,
      run: async (input) => {
        const { results, diagnostics } = retrieveHybrid({
          text: String(input.query),
          locale: ctx.locale,
          profile: ctx.profile,
          topics: Array.isArray(input.topics) ? (input.topics as FinancialTopic[]) : undefined,
          limit: Math.min(Number(input.limit ?? 3) || 3, 4),
        });
        for (const r of results) {
          const cited = toSource(r.source.id, r.snippet);
          if (cited) ctx.citedSources.set(r.source.id, cited);
        }
        if (results.length === 0)
          return {
            passages: [],
            note: "Nothing in the approved library covers this. Say the guidance is general rather than sourced — do NOT invent a citation.",
            diagnostics,
          };
        return {
          passages: results.map((r) => ({
            sourceId: r.source.id,
            title: r.source.title,
            heading: r.chunk.heading,
            publisher: r.source.publisher,
            url: r.source.url,
            passage: r.snippet,
            matchedBy: r.matchedBy,
            sourceFreshness: r.freshness.label,
            note: "Editorial summary of the linked official page — not a verbatim quote.",
          })),
          diagnostics,
        };
      },
    },

    {
      name: "explain_concept",
      description:
        "Look up a U.S. financial term (e.g. credit utilization, APR, APY, ACH, secured credit card, ITIN, FDIC insurance, exchange rate markup) and get a factual kernel plus its sources. Use this when the user asks what something means.",
      input_schema: {
        type: "object",
        properties: { term: { type: "string" } },
        required: ["term"],
      },
      label: (i) => `Looking up the term "${String(i.term)}"`,
      run: async (input) => {
        const concept = findConcept(String(input.term), ctx.locale);
        if (!concept)
          return {
            found: false,
            availableTerms: CONCEPTS.map((c) => c.term),
            hint: "Use search_financial_knowledge instead.",
          };
        for (const id of concept.sourceIds) {
          const cited = toSource(id);
          if (cited) ctx.citedSources.set(id, cited);
        }
        return {
          found: true,
          englishTerm: concept.term,
          factualKernel: concept.kernel.en,
          localisedKernel: pick(concept.kernel, ctx.locale),
          hasReviewedTranslation: concept.kernel[ctx.locale] !== undefined,
          sources: concept.sourceIds.flatMap((id) => {
            const cited = toSource(id);
            return cited ? [{ sourceId: cited.id, publisher: cited.publisher, url: cited.url }] : [];
          }),
          instruction:
            "Keep the English term as-is, then explain it in the user's language using their own numbers from get_user_financial_state.",
        };
      },
    },

    {
      name: "get_user_financial_state",
      description:
        "Read the user's current financial state. Call this before giving personalised advice so you use their real numbers instead of generic examples.",
      input_schema: { type: "object", properties: {} },
      label: () => "Reading your financial profile",
      run: async () => ({
        summary: profileForPrompt(ctx.profile),
        raw: ctx.profile,
        readiness: computeReadiness(ctx.profile, ctx.locale).map((d) => ({
          area: d.key,
          score: d.score,
          gaps: d.reasons,
        })),
      }),
    },

    {
      name: "update_user_financial_state",
      description:
        "Record a change the user just reported (e.g. they received an SSN, opened an account, started a job). Only call this when the user states something new about their situation — never to store a guess.",
      input_schema: {
        type: "object",
        properties: {
          updates: {
            type: "array",
            items: {
              type: "object",
              properties: {
                path: {
                  type: "string",
                  description:
                    "One of: identification.hasSSN, identification.hasITIN, identification.hasPassport, employment.status, employment.occupation, employment.monthlyIncomeUsd, employment.hasDirectDeposit, banking.hasUSBankAccount, credit.hasUSCreditHistory, credit.hasCreditCard, credit.hasSecuredCard, credit.knowsCreditBasics, remittance.sendsMoneyHome, remittance.destinationCountry, remittance.monthlyAmountUsd, housing.stateOrCity, countryOfOrigin, arrivalDate",
                },
                value: {},
              },
              required: ["path", "value"],
            },
          },
        },
        required: ["updates"],
      },
      label: (i) =>
        `Updating your profile (${(i.updates as Array<{ path: string }> | undefined)?.map((u) => u.path).join(", ") ?? ""})`,
      run: async (input) => {
        const updates = (input.updates ?? []) as Array<{ path: string; value: unknown }>;
        const applied: string[] = [];
        const rejected: string[] = [];
        for (const u of updates) {
          if (!isWritablePath(u.path)) {
            rejected.push(`${u.path} (not a writable field)`);
            continue;
          }
          ctx.profile = setPath(ctx.profile, u.path, u.value);
          applied.push(`${u.path} = ${JSON.stringify(u.value)}`);
        }
        if (applied.length) ctx.profileDirty = true;
        return { applied, rejected, newState: profileForPrompt(ctx.profile) };
      },
    },

    {
      name: "get_remittance_options",
      description:
        "Compare money-transfer providers for a corridor and return what the recipient actually receives from each, plus fee, exchange rate, markup vs mid-market, and delivery time. Supports constraints (max fee, deadline in days, minimum recipient amount, payout method). Provider pricing is clearly-labelled DEMO data; say so when you quote it.",
      input_schema: {
        type: "object",
        properties: {
          amountUsd: { type: "number" },
          destinationCountry: {
            type: "string",
            description: `One of: ${CORRIDORS.map((c) => c.country).join(", ")}`,
          },
          maxFeeUsd: { type: "number" },
          maxDeliveryDays: { type: "number" },
          minRecipientAmount: {
            type: "number",
            description: "In the destination currency, e.g. 80000 for ₹80,000.",
          },
          payoutMethod: {
            type: "string",
            enum: ["bank_deposit", "cash_pickup", "mobile_wallet", "any"],
          },
        },
        required: ["amountUsd", "destinationCountry"],
      },
      label: (i) =>
        `Comparing transfer providers: $${Number(i.amountUsd).toLocaleString()} → ${String(i.destinationCountry)}`,
      run: async (input) => {
        const corridor = findCorridor(String(input.destinationCountry));
        if (!corridor)
          return {
            error: `Unsupported corridor. Supported: ${CORRIDORS.map((c) => c.country).join(", ")}`,
          };
        const constraints: RemittanceConstraints = {
          amountUsd: Number(input.amountUsd),
          destinationCountry: corridor.country,
          destinationCurrency: corridor.currency,
          maxFeeUsd: input.maxFeeUsd !== undefined ? Number(input.maxFeeUsd) : null,
          maxDeliveryDays: input.maxDeliveryDays !== undefined ? Number(input.maxDeliveryDays) : null,
          minRecipientAmount:
            input.minRecipientAmount !== undefined ? Number(input.minRecipientAmount) : null,
          payoutMethod: (input.payoutMethod as RemittanceConstraints["payoutMethod"]) ?? "any",
          note: null,
        };
        const comparison = await compareProviders(constraints);
        ctx.lastComparison = comparison;
        for (const id of ["cfpb-money-transfers", "cfpb-sending-money"]) {
          const cited = toSource(id);
          if (cited) ctx.citedSources.set(id, cited);
        }
        return {
          currency: corridor.currency,
          symbol: corridor.symbol,
          midMarketRate: comparison.midMarketRate,
          midMarketRateSource: comparison.rateSource,
          providerPricingIs: "DEMO / synthetic — fictional providers, not live market pricing",
          quotes: comparison.quotes.map((q) => ({
            provider: q.providerName,
            feeUsd: q.feeUsd,
            rate: Math.round(q.fxRate * 10000) / 10000,
            markupVsMidMarketPct: q.fxMarkupPct,
            recipientReceives: Math.round(q.recipientAmount),
            delivery: q.deliveryLabel,
            totalCostUsd: q.totalCostUsd,
            meetsYourConstraints: q.meetsConstraints,
            whyNot: q.constraintFailures,
          })),
          bestForRecipient: comparison.best?.providerName ?? null,
          lowestAdvertisedFee: comparison.cheapestFee?.providerName ?? null,
          extraDeliveredByBestVsLowestFee: comparison.deltaVsCheapestFee,
        };
      },
    },

    {
      name: "generate_financial_plan",
      description:
        "Recompute which next steps are most relevant given the user's CURRENT state. Call this after updating their state so you can tell them what changed in their plan.",
      input_schema: { type: "object", properties: {} },
      label: () => "Recomputing your next steps",
      run: async () => {
        const scored = scoreCandidates(ctx.profile).slice(0, 5);
        for (const c of scored)
          for (const id of c.rule.sourceIds) {
            const cited = toSource(id);
            if (cited) ctx.citedSources.set(id, cited);
          }
        return scored.map((c) => ({
          id: c.rule.id,
          category: c.rule.category,
          relevance: c.score,
          title: c.rule.title.en,
          why: c.rule.why.en,
          action: c.rule.action.en,
          sourceIds: c.rule.sourceIds,
        }));
      },
    },
  ];
}

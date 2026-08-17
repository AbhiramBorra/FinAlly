import type { Source } from "@/lib/types";
import { CORPUS } from "./corpus";
import { bestSnippet, lexicalSearch, tokenize } from "./lexical";
import { profileTopics, semanticSearch } from "./semantic";
import { freshnessFor, freshnessSnapshot, freshnessWeight } from "./freshness";
import { FINANCIAL_SOURCES, sourceById, type FinancialTopic } from "./sources";
import type {
  CorpusChunk,
  Freshness,
  RetrievalQuery,
  RetrievalResult,
  RetrievedChunk,
} from "./types";

export * from "./sources";
export * from "./types";
export { CONCEPTS, findConcept, matchConcepts, conceptByKey, topicsForQuery } from "./concepts";
export { CORPUS, chunkById, chunksForSource } from "./corpus";
export {
  freshnessFor,
  freshnessSnapshot,
  refreshDueSources,
  verifySource,
  getAllChecks,
} from "./freshness";
export { profileTopics } from "./semantic";

/**
 * Hybrid retrieval.
 *
 *   lexical (BM25, English)  ─┐
 *                             ├─ weighted score fusion ─→ rerank ─→ results
 *   semantic (concepts, x10) ─┘
 *
 * WHY NOT RECIPROCAL RANK FUSION
 * ------------------------------
 * RRF is the obvious choice and it was measurably wrong here. It scores a
 * document by where it *ranks* in each list, so a chunk that appears in both
 * lists always beats one that is the single best match in either. Measured on
 * "why is my bank charging me every month", the correct chunk ("Account fees
 * and how to avoid them") had the highest concept score of any candidate and
 * still ranked last, because it had no incidental English word overlap and so
 * scored in only one channel.
 *
 * RRF's rank-only view is the right trade at web scale, where scores are not
 * comparable across shards and lists are long. Over 27 chunks it throws away
 * the one thing that actually distinguishes a strong match from a weak one:
 * magnitude. So each channel is max-normalised to 0..1 — which makes the two
 * comparable without pretending a raw BM25 score means the same as a concept
 * score — and then combined with fixed weights.
 *
 * The semantic channel is weighted higher because it is concept-anchored and
 * therefore high-precision, whereas BM25 here fires readily on generic finance
 * vocabulary ("money", "account", "fee") shared by most of the corpus.
 */
const LEXICAL_WEIGHT = 0.4;
const SEMANTIC_WEIGHT = 0.6;

/** Below this, we say we have no sourced answer rather than citing noise. */
const RELEVANCE_FLOOR = 0.28;

type Candidate = {
  chunk: CorpusChunk;
  lexicalRank: number | null;
  lexicalScore: number;
  semanticRank: number | null;
  semanticScore: number;
};

export function retrieveHybrid(query: RetrievalQuery): RetrievalResult {
  const started = Date.now();
  const locale = query.locale ?? "en";
  const limit = query.limit ?? 3;
  const personalise = query.personalise !== false;

  // Personalising from an empty profile is not personalisation, it is bias:
  // with nothing known, profileTopics() still emits "banking, identification,
  // ssn, itin" from all the nulls and would quietly outrank the actual query.
  const profileIsInformative =
    Boolean(query.profile) &&
    [
      query.profile?.banking.hasUSBankAccount,
      query.profile?.identification.hasSSN,
      query.profile?.identification.hasITIN,
      query.profile?.credit.hasUSCreditHistory,
      query.profile?.remittance.sendsMoneyHome,
    ].some((v) => v !== null && v !== undefined);
  const personalTopics = personalise && profileIsInformative ? profileTopics(query.profile) : [];

  const lexical = lexicalSearch(query.text, 12);
  const semantic = semanticSearch(query.text, {
    locale,
    topics: query.topics ?? [],
    limit: 12,
  });

  /* ----------------------------- fuse ------------------------------ */
  const candidates = new Map<string, Candidate>();
  const ensure = (chunk: CorpusChunk): Candidate => {
    const existing = candidates.get(chunk.id);
    if (existing) return existing;
    const created: Candidate = {
      chunk,
      lexicalRank: null,
      lexicalScore: 0,
      semanticRank: null,
      semanticScore: 0,
    };
    candidates.set(chunk.id, created);
    return created;
  };

  lexical.forEach((hit, i) => {
    const c = ensure(hit.chunk);
    c.lexicalRank = i;
    c.lexicalScore = hit.score;
  });
  semantic.hits.forEach((hit, i) => {
    const c = ensure(hit.chunk);
    c.semanticRank = i;
    c.semanticScore = hit.score;
  });

  // Max-normalise within each channel so the two become comparable without
  // asserting that a BM25 score and a concept score mean the same thing.
  const maxLexical = lexical.length > 0 ? Math.max(...lexical.map((h) => h.score)) : 0;
  const maxSemantic = semantic.hits.length > 0 ? Math.max(...semantic.hits.map((h) => h.score)) : 0;

  const terms = tokenize(query.text);

  /* ---------------------------- rerank ----------------------------- */
  const scored: RetrievedChunk[] = [];
  for (const c of candidates.values()) {
    const source = sourceById(c.chunk.sourceId);
    if (!source) continue; // registry is the allowlist; unknown chunks never surface

    const lexNorm = maxLexical > 0 ? c.lexicalScore / maxLexical : 0;
    const semNorm = maxSemantic > 0 ? c.semanticScore / maxSemantic : 0;
    const fused = LEXICAL_WEIGHT * lexNorm + SEMANTIC_WEIGHT * semNorm;

    // Personalisation: does this chunk speak to where the user actually is?
    const overlap = c.chunk.topics.filter((t) => personalTopics.includes(t)).length;
    const personal = personalTopics.length === 0 ? 0 : overlap / c.chunk.topics.length;

    const freshness = freshnessFor(source.id);
    const fresh = freshnessWeight(freshness);

    // Personalisation nudges, never dominates: the question asked always
    // matters more than the profile we hold.
    const score = fused * (1 + 0.18 * personal) * fresh;

    const matchedBy: Array<"lexical" | "semantic"> = [];
    if (c.lexicalRank !== null) matchedBy.push("lexical");
    if (c.semanticRank !== null) matchedBy.push("semantic");

    scored.push({
      chunk: c.chunk,
      source,
      freshness,
      score,
      signals: {
        lexical: Math.round(c.lexicalScore * 1000) / 1000,
        semantic: Math.round(c.semanticScore * 1000) / 1000,
        personal: Math.round(personal * 1000) / 1000,
        freshness: fresh,
        fused: Math.round(fused * 100000) / 100000,
      },
      snippet: bestSnippet(c.chunk.body, terms.length ? terms : c.chunk.topics),
      matchedBy,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Cap chunks per source rather than hard-limiting to one. A page legitimately
  // has two relevant passages, and excluding the second forces a weaker result
  // from another source into the slot — but letting one page fill every slot
  // would overstate corroboration, since three paragraphs of the same CFPB page
  // read to a user as three independent sources.
  const MAX_PER_SOURCE = 2;
  const perSource = new Map<string, number>();
  const diversified: RetrievedChunk[] = [];
  for (const r of scored) {
    const used = perSource.get(r.source.id) ?? 0;
    if (used >= MAX_PER_SOURCE) continue;
    perSource.set(r.source.id, used + 1);
    diversified.push(r);
    if (diversified.length >= limit) break;
  }

  const belowFloor = diversified.length === 0 || diversified[0].score < RELEVANCE_FLOOR;
  const results = belowFloor ? [] : diversified;

  return {
    results,
    diagnostics: {
      query: query.text.slice(0, 200),
      locale,
      matchedConcepts: semantic.matchedConcepts,
      inferredTopics: [...new Set([...semantic.inferredTopics, ...personalTopics])],
      lexicalCandidates: lexical.length,
      semanticCandidates: semantic.hits.length,
      returned: results.length,
      belowFloor,
      tookMs: Date.now() - started,
    },
  };
}

/* ------------------------------------------------------------------ *
 * Presentation helpers
 * ------------------------------------------------------------------ */

const freshnessForSource = (id: string): Freshness => freshnessFor(id);

export function toSource(sourceId: string, excerpt?: string): Source | null {
  const s = sourceById(sourceId);
  if (!s) return null;
  const f = freshnessForSource(s.id);
  return {
    id: s.id,
    title: s.title,
    publisher: s.publisher,
    url: s.url,
    summarised: true,
    excerpt,
    freshness: {
      state: f.state,
      label: f.label,
      lastCheckedAt: f.lastCheckedAt,
      driftDetected: f.driftDetected,
    },
  };
}

export const sourcesByIds = (ids: string[]): Source[] =>
  [...new Set(ids)]
    .map((id) => toSource(id))
    .filter((s): s is Source => s !== null);

/**
 * Convenience wrapper used by the agent and the offline engine.
 * Returns citation-ready sources with the matching excerpt attached.
 */
export function retrieveSources(
  text: string,
  limit = 3,
  options: Omit<RetrievalQuery, "text" | "limit"> = {},
): Source[] {
  const { results } = retrieveHybrid({ text, limit, ...options });
  return results
    .map((r) => toSource(r.source.id, r.snippet))
    .filter((s): s is Source => s !== null);
}

/** Registry + freshness, for the status endpoint and the admin panel. */
export function registryStatus() {
  const snapshot = freshnessSnapshot();
  const sources = FINANCIAL_SOURCES.map((s) => ({
    ...s,
    chunks: CORPUS.filter((c) => c.sourceId === s.id).length,
    freshness: snapshot.get(s.id)!,
  }));
  const counts = sources.reduce<Record<string, number>>((acc, s) => {
    acc[s.freshness.state] = (acc[s.freshness.state] ?? 0) + 1;
    return acc;
  }, {});
  return {
    sources,
    totals: {
      sources: FINANCIAL_SOURCES.length,
      chunks: CORPUS.length,
      byFreshness: counts,
      drifted: sources.filter((s) => s.freshness.driftDetected).map((s) => s.id),
    },
  };
}

export type { FinancialTopic };

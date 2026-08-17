import { CORPUS } from "./corpus";
import type { CorpusChunk } from "./types";

/**
 * Lexical retrieval: BM25 over the English corpus.
 *
 * Dependency-free and local on purpose. Retrieval must behave identically with
 * or without an API key, and "where did this claim come from?" should never
 * depend on a network round-trip.
 *
 * This channel is strong for English queries and near-useless for the other
 * nine languages — see semantic.ts, which exists to cover exactly that gap.
 */

const STOP = new Set(
  `a an the and or of to in for on with is are was were be been do does did i my me you your it this that
   what how why when where which who whom can could should would will shall may might must about from as at by
   क्या कैसे क्यों है हैं का की के मैं मेरा मुझे और या में से पर को नहीं हो
   que como por para de la el los las un una y o en es son con mi me tu su del al se no lo
   le les des du et ou pour dans sur est sont avec mon ma mes vous votre
   o os as um uma e ou em no na para com meu minha seu sua
   и в на с по для не что как это я мой мне вы ваш
   في من على إلى عن هذا هذه ما هل كيف لماذا
   এই সেই এবং বা কি কেন কীভাবে আমি আমার আপনি
   کیا کیسے کیوں ہے ہیں کا کی کے میں میرا مجھے اور یا سے پر کو نہیں`
    .split(/\s+/)
    .filter(Boolean),
);

export const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));

type Indexed = { chunk: CorpusChunk; tf: Map<string, number>; len: number };

const buildIndex = () => {
  const docs: Indexed[] = CORPUS.map((chunk) => {
    // Heading and topics repeated as a cheap, effective field boost.
    const text = [
      chunk.heading,
      chunk.heading,
      chunk.topics.join(" "),
      chunk.topics.join(" ").replace(/-/g, " "),
      chunk.concepts.join(" ").replace(/_/g, " "),
      chunk.body,
    ].join(" ");
    const tokens = tokenize(text);
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { chunk, tf, len: tokens.length };
  });

  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / Math.max(docs.length, 1);
  return { docs, df, avgLen };
};

const INDEX = buildIndex();
const K1 = 1.4;
const B = 0.72;

export interface LexicalHit {
  chunk: CorpusChunk;
  score: number;
  terms: string[];
}

/**
 * Hits scoring below this fraction of the best hit are dropped before fusion.
 *
 * RRF ranks rather than scores, so without this a query whose only "match" is a
 * generic word like "money" still hands its top hit rank 0 — and rank 0 is
 * indistinguishable from a genuinely strong match once fused. That is how a
 * retrieval system ends up confidently citing a page about deposit insurance
 * for a question about scams.
 */
const LEXICAL_RELATIVE_FLOOR = 0.45;

export function lexicalSearch(query: string, limit = 12): LexicalHit[] {
  const terms = tokenize(query);
  if (terms.length === 0) return [];

  const N = INDEX.docs.length;
  const scored = INDEX.docs.map(({ chunk, tf, len }) => {
    let score = 0;
    for (const term of terms) {
      const f = tf.get(term);
      if (!f) continue;
      const n = INDEX.df.get(term) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * len) / INDEX.avgLen)));
    }
    return { chunk, score, terms };
  });

  const ranked = scored.filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return [];

  const best = ranked[0].score;
  return ranked.filter((r) => r.score >= best * LEXICAL_RELATIVE_FLOOR).slice(0, limit);
}

/** Pull the most query-relevant sentences out of a chunk body. */
export function bestSnippet(body: string, terms: string[], maxSentences = 2): string {
  const sentences = body.split(/(?<=\.)\s+/).filter((s) => s.trim().length > 25);
  if (sentences.length === 0) return body.slice(0, 260);
  const scored = sentences.map((s) => {
    const lower = s.toLowerCase();
    return { s, n: terms.reduce((acc, t) => acc + (lower.includes(t) ? 1 : 0), 0) };
  });
  const top = [...scored].sort((a, b) => b.n - a.n).slice(0, maxSentences).map((x) => x.s);
  // Preserve original order so the excerpt still reads as prose.
  return sentences.filter((s) => top.includes(s)).join(" ").trim();
}

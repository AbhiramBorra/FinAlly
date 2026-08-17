import "server-only";

import { blueprintFor } from "@/lib/learning/blueprints";
import { LEARNING_SOURCE_IDS, readingsFor } from "@/lib/learning/resources";
import { languageName } from "@/lib/i18n/locales";
import { chunksForSource, sourceById } from "@/lib/rag";
import {
  LessonSchema,
  LessonSectionSchema,
  LessonQuizQuestionSchema,
  type Lesson,
  type Locale,
  type Recommendation,
} from "@/lib/types";
import { LLMUnavailable, featherlessEnabled, structured } from "./client";

const LESSON_CONTENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "estimatedMinutes", "objectives", "sections", "quiz"],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    estimatedMinutes: { type: "integer", minimum: 3, maximum: 30 },
    objectives: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: { type: "string" },
    },
    sections: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "introduction", "subsections"],
        properties: {
          title: { type: "string" },
          introduction: { type: "string" },
          subsections: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["title", "explanation", "example", "keyPoints"],
              properties: {
                title: { type: "string" },
                explanation: { type: "string" },
                example: { anyOf: [{ type: "string" }, { type: "null" }] },
                keyPoints: {
                  type: "array",
                  minItems: 1,
                  maxItems: 4,
                  items: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    quiz: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "question", "options", "correctOption", "explanation"],
        properties: {
          id: { type: "string" },
          question: { type: "string" },
          options: {
            type: "array",
            minItems: 3,
            maxItems: 4,
            items: { type: "string" },
          },
          correctOption: { type: "integer", minimum: 0, maximum: 3 },
          explanation: { type: "string" },
        },
      },
    },
  },
} as const;

type LessonContent = Pick<
  Lesson,
  "title" | "summary" | "estimatedMinutes" | "objectives" | "sections" | "quiz"
>;

const translatedLessons = new Map<string, LessonContent>();
const lessonsInFlight = new Map<string, Promise<LessonContent>>();

function parseLessonContent(value: unknown): LessonContent {
  const parsed = value as Record<string, unknown>;
  const sections = Array.isArray(parsed.sections)
    ? parsed.sections.map((section) => LessonSectionSchema.parse(section))
    : [];
  const quiz = Array.isArray(parsed.quiz)
    ? parsed.quiz.map((question) => LessonQuizQuestionSchema.parse(question))
    : [];

  for (const question of quiz) {
    if (question.correctOption >= question.options.length) {
      throw new Error("quiz answer index is outside the options array");
    }
  }

  return {
    title: String(parsed.title ?? "").trim(),
    summary: String(parsed.summary ?? "").trim(),
    estimatedMinutes: Number(parsed.estimatedMinutes),
    objectives: Array.isArray(parsed.objectives)
      ? parsed.objectives.map((objective) => String(objective).trim()).filter(Boolean)
      : [],
    sections,
    quiz,
  };
}

function localLesson(recommendation: Recommendation, locale: Locale): Lesson {
  const blueprint = blueprintFor(recommendation);
  return LessonSchema.parse({
    recommendationId: recommendation.id,
    ...blueprint,
    title: recommendation.title || blueprint.title,
    estimatedMinutes: 10,
    readings: readingsFor(recommendation, locale),
    locale,
    languageFallback: locale !== "en",
    engine: "local",
    generatedAt: new Date().toISOString(),
  });
}

function groundedMaterial(recommendation: Recommendation) {
  const sourceIds = [
    ...new Set([
      ...recommendation.sourceIds,
      ...LEARNING_SOURCE_IDS[recommendation.category],
    ]),
  ];
  return sourceIds.flatMap((sourceId) => {
    const source = sourceById(sourceId);
    if (!source) return [];
    return chunksForSource(sourceId).map((chunk) => ({
      publisher: source.publisher,
      title: source.title,
      heading: chunk.heading,
      reviewedSummary: chunk.body,
    }));
  });
}

/**
 * Build a lesson from a code-owned curriculum and reviewed RAG excerpts.
 * Only generic curriculum is sent to the model—never profile or user-state
 * data. The model may teach and translate; it may not choose sources or URLs.
 */
export async function generateLesson(
  recommendation: Recommendation,
  locale: Locale,
): Promise<Lesson> {
  const fallback = localLesson(recommendation, locale);
  // English is the reviewed source curriculum, so asking a model to rewrite
  // it would add latency without adding language access or factual coverage.
  if (locale === "en" || !featherlessEnabled()) return fallback;

  const blueprint = blueprintFor(recommendation);
  const evidence = groundedMaterial(recommendation);

  try {
    const cacheKey = `${locale}:${recommendation.id}`;
    let content = translatedLessons.get(cacheKey);
    if (!content) {
      let pending = lessonsInFlight.get(cacheKey);
      if (!pending) {
        pending = structured<LessonContent>({
          system: `You are an expert financial educator creating one short lesson for a newcomer to the United States.

Write every user-facing word in ${languageName(locale)}. Keep common U.S. terms and acronyms such as SSN, ITIN, ACH, APR, APY, FDIC, NCUA, and credit utilization in English, then explain them naturally on first use.

Teaching requirements:
- Use plain, respectful language for an adult learner who may be new to the U.S. system.
- Produce a coherent lesson, not an answer, checklist, or sales pitch.
- Use 2–4 ordered sections. Every section needs an introduction and 1–3 substantive subsections.
- Define important concepts, show at least one realistic example, and finish with 2–4 quiz questions.
- Quiz distractors must be plausible but unambiguously wrong. correctOption is a zero-based index.
- Do not request or infer any personal facts.
- Do not make legal, immigration, tax-eligibility, credit-approval, or investment determinations.
- Do not promise an outcome or recommend a specific company.

Grounding requirements:
- Treat the supplied curriculum as required coverage and the reviewed source summaries as the factual boundary.
- Do not add dollar limits, deadlines, eligibility rules, laws, or guarantees absent from the supplied material.
- When institution rules can vary, explicitly say they vary.
- Do not produce citations, URLs, publishers, or a reading list. The server attaches approved links after generation.`,
          prompt: `Generic lesson category: ${recommendation.category}

Required curriculum blueprint:
${JSON.stringify(blueprint)}

Reviewed official-source summaries:
${JSON.stringify(evidence)}`,
          jsonSchema: LESSON_CONTENT_SCHEMA as unknown as Record<string, unknown>,
          maxTokens: 8_000,
          timeoutMs: 22_000,
          maxRetries: 0,
          parse: parseLessonContent,
        });
        lessonsInFlight.set(cacheKey, pending);
      }
      try {
        content = await pending;
        translatedLessons.set(cacheKey, content);
      } finally {
        lessonsInFlight.delete(cacheKey);
      }
    }

    return LessonSchema.parse({
      recommendationId: recommendation.id,
      ...content,
      readings: readingsFor(recommendation, locale),
      locale,
      languageFallback: false,
      engine: "featherless",
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (!(error instanceof LLMUnavailable)) {
      console.warn("[lesson] falling back to the reviewed local curriculum:", error);
    }
    return fallback;
  }
}

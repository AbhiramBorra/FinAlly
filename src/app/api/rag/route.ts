import { refreshDueSources, registryStatus, retrieveHybrid } from "@/lib/rag";
import { ensureUser } from "@/lib/db/repo";
import { jsonError, requestLocale, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Retrieval operations surface.
 *
 * GET  → the source registry with live freshness. This is the "can I trust
 *        what this app cites?" view, and it is deliberately readable by
 *        anyone: a citation system that hides its own staleness is worse than
 *        one that has none.
 * POST { query } → run hybrid retrieval and return full diagnostics. Used to
 *        demonstrate that non-English queries retrieve at all.
 * POST { refresh: true } → re-verify sources that are past their interval.
 */

export async function GET() {
  return safeHandler(async () => registryStatus(), "rag.status");
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    query?: string;
    refresh?: boolean;
    force?: boolean;
    limit?: number;
  } | null;
  if (!body) return jsonError("Invalid request.", 422);

  if (body.refresh) {
    return safeHandler(async () => {
      const summary = await refreshDueSources({ force: Boolean(body.force) });
      return {
        refresh: summary,
        note: "Verification only. Drift is flagged for human review; the corpus is never rewritten from a fetch.",
        status: registryStatus(),
      };
    }, "rag.refresh");
  }

  const query = body.query?.trim();
  if (!query) return jsonError("Provide a `query`, or `refresh: true`.", 422);

  return safeHandler(async () => {
    const id = userIdFrom(req);
    const user = ensureUser(id);
    const locale = requestLocale(req, user.profile.preferredLanguage);
    const { results, diagnostics } = retrieveHybrid({
      text: query,
      locale,
      profile: user.profile,
      limit: Math.min(Math.max(Number(body.limit ?? 3) || 3, 1), 6),
    });

    return {
      diagnostics,
      results: results.map((r) => ({
        sourceId: r.source.id,
        publisher: r.source.publisher,
        title: r.source.title,
        heading: r.chunk.heading,
        url: r.source.url,
        snippet: r.snippet,
        score: Math.round(r.score * 100000) / 100000,
        matchedBy: r.matchedBy,
        signals: r.signals,
        freshness: r.freshness,
      })),
    };
  }, "rag.query");
}

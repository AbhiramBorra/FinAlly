import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { FINANCIAL_SOURCES, type FinancialSourceDefinition } from "./sources";
import type { Freshness, FreshnessState } from "./types";

/**
 * Freshness tracking for the source registry.
 *
 * WHAT THIS DOES AND DELIBERATELY DOES NOT DO
 * -------------------------------------------
 * It re-fetches each approved page on a cadence, records whether the page is
 * still reachable, and hashes the extracted text to detect that the guidance
 * has changed. It **flags drift for human review**; it never rewrites the
 * corpus from what it fetched.
 *
 * That restraint is the whole point. Auto-ingesting whatever a government page
 * says today, unreviewed, into text that a newcomer will act on financially is
 * how a retrieval system starts confidently citing something nobody checked.
 * A stale-but-reviewed summary that is visibly labelled as due for review is
 * safer than a fresh unreviewed one.
 *
 * Retrieval consumes freshness as a ranking signal, and the UI renders it on
 * every citation, so a source can never look more current than it is.
 */

export interface SourceCheck {
  sourceId: string;
  checkedAt: string;
  ok: boolean;
  httpStatus: number | null;
  contentHash: string | null;
  previousHash: string | null;
  driftDetected: boolean;
  error: string | null;
}

const HOUR_MS = 60 * 60 * 1000;

/* ------------------------------------------------------------------ *
 * Store
 * ------------------------------------------------------------------ */

type Row = {
  source_id: string;
  checked_at: string;
  ok: number;
  http_status: number | null;
  content_hash: string | null;
  previous_hash: string | null;
  drift_detected: number;
  error: string | null;
};

const toCheck = (r: Row): SourceCheck => ({
  sourceId: r.source_id,
  checkedAt: r.checked_at,
  ok: Boolean(r.ok),
  httpStatus: r.http_status,
  contentHash: r.content_hash,
  previousHash: r.previous_hash,
  driftDetected: Boolean(r.drift_detected),
  error: r.error,
});

export function getCheck(sourceId: string): SourceCheck | null {
  const row = getDb()
    .prepare(`SELECT * FROM source_checks WHERE source_id = ?`)
    .get(sourceId) as Row | undefined;
  return row ? toCheck(row) : null;
}

export function getAllChecks(): Map<string, SourceCheck> {
  const rows = getDb().prepare(`SELECT * FROM source_checks`).all() as Row[];
  return new Map(rows.map((r) => [r.source_id, toCheck(r)]));
}

function saveCheck(check: SourceCheck) {
  getDb()
    .prepare(
      `INSERT INTO source_checks
         (source_id, checked_at, ok, http_status, content_hash, previous_hash, drift_detected, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(source_id) DO UPDATE SET
         checked_at = excluded.checked_at,
         ok = excluded.ok,
         http_status = excluded.http_status,
         content_hash = excluded.content_hash,
         previous_hash = excluded.previous_hash,
         drift_detected = excluded.drift_detected,
         error = excluded.error`,
    )
    .run(
      check.sourceId,
      check.checkedAt,
      check.ok ? 1 : 0,
      check.httpStatus,
      check.contentHash,
      check.previousHash,
      check.driftDetected ? 1 : 0,
      check.error,
    );
}

/* ------------------------------------------------------------------ *
 * Freshness computation
 * ------------------------------------------------------------------ */

const LABEL: Record<FreshnessState, string> = {
  fresh: "Verified recently",
  due: "Re-check due",
  stale: "Overdue for re-check",
  unchecked: "Not yet verified in this deployment",
  unverifiable: "Publisher blocks automated checks",
};

export function computeFreshness(
  source: FinancialSourceDefinition,
  check: SourceCheck | null,
  now = Date.now(),
): Freshness {
  // A publisher that refuses automated requests can never be machine-verified.
  // Saying "fresh" for those would be a lie, so they get their own state.
  if (source.verification === "blocked" && (!check || !check.ok)) {
    return {
      state: "unverifiable",
      ageHours: null,
      dueInHours: null,
      lastCheckedAt: check?.checkedAt ?? null,
      driftDetected: false,
      label: LABEL.unverifiable,
    };
  }

  if (!check || !check.checkedAt) {
    return {
      state: "unchecked",
      ageHours: null,
      dueInHours: null,
      lastCheckedAt: null,
      driftDetected: false,
      label: LABEL.unchecked,
    };
  }

  const ageHours = (now - new Date(check.checkedAt).getTime()) / HOUR_MS;
  const dueInHours = source.refreshIntervalHours - ageHours;

  let state: FreshnessState;
  if (!check.ok) state = "stale";
  else if (ageHours <= source.refreshIntervalHours) state = "fresh";
  else if (ageHours <= source.refreshIntervalHours * 2) state = "due";
  else state = "stale";

  return {
    state,
    ageHours: Math.round(ageHours * 10) / 10,
    dueInHours: Math.round(dueInHours * 10) / 10,
    lastCheckedAt: check.checkedAt,
    driftDetected: check.driftDetected,
    label: check.driftDetected ? `${LABEL[state]} · content changed since review` : LABEL[state],
  };
}

/** Ranking multiplier. Never zero — a stale source still beats no source. */
export function freshnessWeight(f: Freshness): number {
  switch (f.state) {
    case "fresh":
      return 1;
    case "unverifiable":
      return 0.92;
    case "unchecked":
      return 0.85;
    case "due":
      return 0.75;
    case "stale":
      return 0.5;
  }
}

export function freshnessFor(sourceId: string, now = Date.now()): Freshness {
  const source = FINANCIAL_SOURCES.find((s) => s.id === sourceId);
  if (!source)
    return {
      state: "unchecked",
      ageHours: null,
      dueInHours: null,
      lastCheckedAt: null,
      driftDetected: false,
      label: LABEL.unchecked,
    };
  return computeFreshness(source, getCheck(sourceId), now);
}

/** Freshness for every registered source, computed in one pass. */
export function freshnessSnapshot(now = Date.now()): Map<string, Freshness> {
  const checks = getAllChecks();
  return new Map(
    FINANCIAL_SOURCES.map((s) => [s.id, computeFreshness(s, checks.get(s.id) ?? null, now)]),
  );
}

/* ------------------------------------------------------------------ *
 * Verification
 * ------------------------------------------------------------------ */

/** Strip markup and volatile chrome so the hash tracks guidance, not banners. */
function extractText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    // Dates, times and cache-busting ids change on every request and would
    // otherwise register as drift on every single check.
    .replace(/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/g, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 32);

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36";

export async function verifySource(
  source: FinancialSourceDefinition,
  timeoutMs = 12000,
): Promise<SourceCheck> {
  const previous = getCheck(source.id);
  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "user-agent": BROWSER_UA, accept: "text/html,*/*" },
    });
    clearTimeout(timer);

    if (!res.ok) {
      const check: SourceCheck = {
        sourceId: source.id,
        checkedAt,
        ok: false,
        httpStatus: res.status,
        contentHash: previous?.contentHash ?? null,
        previousHash: previous?.contentHash ?? null,
        driftDetected: previous?.driftDetected ?? false,
        error: `HTTP ${res.status}`,
      };
      saveCheck(check);
      return check;
    }

    const contentHash = hash(extractText(await res.text()));
    const drift = Boolean(previous?.contentHash && previous.contentHash !== contentHash);
    const check: SourceCheck = {
      sourceId: source.id,
      checkedAt,
      ok: true,
      httpStatus: res.status,
      contentHash,
      previousHash: previous?.contentHash ?? null,
      // Drift stays sticky until a human re-reviews the summary; a second
      // clean check must not quietly clear the flag.
      driftDetected: drift || Boolean(previous?.driftDetected),
      error: null,
    };
    saveCheck(check);
    return check;
  } catch (err) {
    clearTimeout(timer);
    const check: SourceCheck = {
      sourceId: source.id,
      checkedAt,
      ok: false,
      httpStatus: null,
      contentHash: previous?.contentHash ?? null,
      previousHash: previous?.contentHash ?? null,
      driftDetected: previous?.driftDetected ?? false,
      error: (err as Error).name === "AbortError" ? "timeout" : (err as Error).message,
    };
    saveCheck(check);
    return check;
  }
}

/** Re-verify sources whose refresh interval has elapsed. */
export async function refreshDueSources(options: { force?: boolean } = {}) {
  const now = Date.now();
  const checks = getAllChecks();
  const due = FINANCIAL_SOURCES.filter((s) => {
    if (options.force) return true;
    const f = computeFreshness(s, checks.get(s.id) ?? null, now);
    return f.state !== "fresh";
  });

  // Sequential on purpose: this hits government sites, and a burst of parallel
  // requests from one IP is exactly what gets an egress WAF-blocked.
  const results: SourceCheck[] = [];
  for (const source of due) results.push(await verifySource(source));

  return {
    checked: results.length,
    skipped: FINANCIAL_SOURCES.length - results.length,
    reachable: results.filter((r) => r.ok).length,
    unreachable: results.filter((r) => !r.ok).length,
    drifted: results.filter((r) => r.driftDetected).map((r) => r.sourceId),
    results,
  };
}

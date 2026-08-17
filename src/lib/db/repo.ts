import { randomUUID } from "node:crypto";
import { getDb } from "./index";
import {
  FinancialProfileSchema,
  PlanSchema,
  emptyProfile,
  type FinancialProfile,
  type LifeEvent,
  type Locale,
  type Plan,
} from "@/lib/types";

export type UserRow = {
  id: string;
  locale: Locale;
  profile: FinancialProfile;
  plan: Plan | null;
  onboarded: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta: Record<string, unknown> | null;
  createdAt: string;
};

const now = () => new Date().toISOString();

const parseProfile = (json: string, locale: Locale): FinancialProfile => {
  try {
    return FinancialProfileSchema.parse(JSON.parse(json));
  } catch {
    return emptyProfile(locale);
  }
};

const parsePlan = (json: string | null): Plan | null => {
  if (!json) return null;
  try {
    return PlanSchema.parse(JSON.parse(json));
  } catch {
    return null;
  }
};

export function getUser(id: string): UserRow | null {
  const row = getDb()
    .prepare(
      `SELECT id, locale, profile_json, plan_json, onboarded, created_at, updated_at
       FROM users WHERE id = ?`,
    )
    .get(id) as
    | {
        id: string;
        locale: Locale;
        profile_json: string;
        plan_json: string | null;
        onboarded: number;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    locale: row.locale,
    profile: parseProfile(row.profile_json, row.locale),
    plan: parsePlan(row.plan_json),
    onboarded: Boolean(row.onboarded),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function ensureUser(id: string, locale: Locale = "en"): UserRow {
  const existing = getUser(id);
  if (existing) return existing;
  const profile = emptyProfile(locale);
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO users (id, locale, profile_json, plan_json, onboarded, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 0, ?, ?)`,
    )
    .run(id, locale, JSON.stringify(profile), ts, ts);
  return { id, locale, profile, plan: null, onboarded: false, createdAt: ts, updatedAt: ts };
}

export function saveProfile(id: string, profile: FinancialProfile) {
  getDb()
    .prepare(`UPDATE users SET profile_json = ?, locale = ?, updated_at = ? WHERE id = ?`)
    .run(JSON.stringify(profile), profile.preferredLanguage, now(), id);
}

export function savePlan(id: string, plan: Plan) {
  getDb()
    .prepare(`UPDATE users SET plan_json = ?, updated_at = ? WHERE id = ?`)
    .run(JSON.stringify(plan), now(), id);
}

export function setLocale(id: string, locale: Locale) {
  const user = ensureUser(id, locale);
  const profile = { ...user.profile, preferredLanguage: locale };
  getDb()
    .prepare(`UPDATE users SET locale = ?, profile_json = ?, updated_at = ? WHERE id = ?`)
    .run(locale, JSON.stringify(profile), now(), id);
}

export function setOnboarded(id: string, value: boolean) {
  getDb()
    .prepare(`UPDATE users SET onboarded = ?, updated_at = ? WHERE id = ?`)
    .run(value ? 1 : 0, now(), id);
}

export function addEvent(userId: string, event: LifeEvent) {
  getDb()
    .prepare(`INSERT INTO events (id, user_id, event_json, created_at) VALUES (?, ?, ?, ?)`)
    .run(event.id || randomUUID(), userId, JSON.stringify(event), event.detectedAt || now());
}

export function listEvents(userId: string, limit = 20): LifeEvent[] {
  const rows = getDb()
    .prepare(`SELECT event_json FROM events WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`)
    .all(userId, limit) as Array<{ event_json: string }>;
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.event_json) as LifeEvent;
      } catch {
        return null;
      }
    })
    .filter((e): e is LifeEvent => Boolean(e));
}

export function addMessage(
  userId: string,
  role: "user" | "assistant",
  content: string,
  meta?: Record<string, unknown>,
) {
  getDb()
    .prepare(
      `INSERT INTO messages (id, user_id, role, content, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), userId, role, content, meta ? JSON.stringify(meta) : null, now());
}

export function listMessages(userId: string, limit = 40): ChatMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT id, role, content, meta_json, created_at FROM messages
       WHERE user_id = ? ORDER BY created_at ASC LIMIT ?`,
    )
    .all(userId, limit) as Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    meta_json: string | null;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    meta: r.meta_json ? (JSON.parse(r.meta_json) as Record<string, unknown>) : null,
    createdAt: r.created_at,
  }));
}

export function resetUser(id: string) {
  const db = getDb();
  db.prepare(`DELETE FROM events WHERE user_id = ?`).run(id);
  db.prepare(`DELETE FROM messages WHERE user_id = ?`).run(id);
  db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
}

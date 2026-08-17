import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

let db: Database.Database | null = null;

/**
 * SQLite is plenty for an MVP and keeps the demo self-contained (no external
 * service to be down during judging). Nothing sensitive is stored: the schema
 * has no field for account numbers, card numbers, SSN digits or credentials.
 */
export function getDb(): Database.Database {
  if (db) return db;

  const file = process.env.DATABASE_PATH ?? ".data/landing.db";
  const dir = path.dirname(file);
  if (dir && dir !== "." && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      locale        TEXT NOT NULL DEFAULT 'en',
      profile_json  TEXT NOT NULL,
      plan_json     TEXT,
      onboarded     INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      event_json  TEXT NOT NULL,
      created_at  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS messages (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      role        TEXT NOT NULL,
      content     TEXT NOT NULL,
      meta_json   TEXT,
      created_at  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id, created_at ASC);

    -- Verification log for the RAG source registry. Records whether each
    -- approved page was reachable and whether its content changed since the
    -- last check. Deliberately stores a hash, not the page body: this system
    -- flags drift for review, it does not silently ingest new content.
    CREATE TABLE IF NOT EXISTS source_checks (
      source_id       TEXT PRIMARY KEY,
      checked_at      TEXT NOT NULL,
      ok              INTEGER NOT NULL,
      http_status     INTEGER,
      content_hash    TEXT,
      previous_hash   TEXT,
      drift_detected  INTEGER NOT NULL DEFAULT 0,
      error           TEXT
    );
  `);
  return db;
}

import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

let _db: Database.Database | null = null;

/**
 * Returns a singleton SQLite connection, creating the data dir + schema on first use.
 * Also runs the one-time CSV seed (see lib/seed.ts) when the contacts table is empty.
 */
export function getDb(): Database.Database {
  if (_db) return _db;

  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const db = new Database(path.join(dataDir, "crm.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  initSchema(db);
  _db = db;

  // Lazy import to avoid a circular dependency (seed.ts imports getDb).
  const { seedIfEmpty } = require("./seed") as typeof import("./seed");
  seedIfEmpty(db);

  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS contacts (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      email_normalized TEXT NOT NULL UNIQUE,
      email_display   TEXT NOT NULL,
      name            TEXT,
      org             TEXT,
      title           TEXT,
      phone           TEXT,
      source          TEXT NOT NULL DEFAULT 'csv',
      notes           TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS properties (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id         INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      property_id        TEXT UNIQUE,
      name               TEXT,
      address            TEXT,
      city               TEXT,
      state              TEXT,
      zip                TEXT,
      total_units        INTEGER,
      assisted_units     INTEGER,
      occupancy_pct      REAL,
      reac_score         TEXT,
      reac_date          TEXT,
      property_category  TEXT,
      client_group_name  TEXT,
      troubled_code      TEXT,
      on_watch_list      INTEGER,
      opiis_risk         TEXT,
      site_phone         TEXT,
      hud_project_manager TEXT,
      hud_hub            TEXT,
      raw_json           TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_properties_contact ON properties(contact_id);

    CREATE TABLE IF NOT EXISTS sends (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id  INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      subject     TEXT,
      body        TEXT,
      status      TEXT NOT NULL,
      error       TEXT,
      sent_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sends_contact ON sends(contact_id);

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

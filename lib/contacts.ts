import type Database from "better-sqlite3";
import { getDb } from "./db";
import { normalizeEmail, parseCsv, type ParsedProperty } from "./csv";

export interface PropertyRow {
  id: number;
  property_id: string | null;
  name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  total_units: number | null;
  assisted_units: number | null;
  occupancy_pct: number | null;
  reac_score: string | null;
  reac_date: string | null;
  property_category: string | null;
  client_group_name: string | null;
  troubled_code: string | null;
  on_watch_list: number | null;
  opiis_risk: string | null;
  site_phone: string | null;
  hud_project_manager: string | null;
  hud_hub: string | null;
}

export interface ContactWithProperties {
  id: number;
  email: string;
  name: string | null;
  org: string | null;
  title: string | null;
  phone: string | null;
  source: string;
  notes: string | null;
  propertyCount: number;
  totalUnits: number;
  watchListCount: number;
  lastSentAt: string | null;
  lastSentStatus: string | null;
  properties: PropertyRow[];
}

/** Insert/update a contact by normalized email; returns its id. */
function upsertContact(
  db: Database.Database,
  c: { emailNormalized: string; emailDisplay: string; name: string; org: string; title: string; phone: string },
  source: string
): number {
  const existing = db
    .prepare("SELECT id FROM contacts WHERE email_normalized = ?")
    .get(c.emailNormalized) as { id: number } | undefined;

  if (existing) {
    // Backfill any fields that were previously blank.
    db.prepare(
      `UPDATE contacts SET
        name  = COALESCE(NULLIF(name,  ''), ?),
        org   = COALESCE(NULLIF(org,   ''), ?),
        title = COALESCE(NULLIF(title, ''), ?),
        phone = COALESCE(NULLIF(phone, ''), ?)
       WHERE id = ?`
    ).run(c.name, c.org, c.title, c.phone, existing.id);
    return existing.id;
  }

  const info = db
    .prepare(
      `INSERT INTO contacts (email_normalized, email_display, name, org, title, phone, source)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(c.emailNormalized, c.emailDisplay, c.name, c.org, c.title, c.phone, source);
  return Number(info.lastInsertRowid);
}

/** Insert a property under a contact, skipping duplicates by property_id. */
function insertProperty(db: Database.Database, contactId: number, p: ParsedProperty): boolean {
  if (p.propertyId) {
    const dup = db
      .prepare("SELECT 1 FROM properties WHERE property_id = ?")
      .get(p.propertyId);
    if (dup) return false;
  }
  db.prepare(
    `INSERT INTO properties (
      contact_id, property_id, name, address, city, state, zip,
      total_units, assisted_units, occupancy_pct, reac_score, reac_date,
      property_category, client_group_name, troubled_code, on_watch_list,
      opiis_risk, site_phone, hud_project_manager, hud_hub, raw_json
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    contactId,
    p.propertyId || null,
    p.name,
    p.address,
    p.city,
    p.state,
    p.zip,
    p.totalUnits,
    p.assistedUnits,
    p.occupancyPct,
    p.reacScore,
    p.reacDate,
    p.propertyCategory,
    p.clientGroupName,
    p.troubledCode,
    p.onWatchList ? 1 : 0,
    p.opiisRisk,
    p.sitePhone,
    p.hudProjectManager,
    p.hudHub,
    JSON.stringify(p.raw)
  );
  return true;
}

/**
 * Import CSV text: group rows by normalized email, upsert contacts, append
 * properties (skipping duplicate property_ids). Returns import counts.
 */
export function importCsv(db: Database.Database, text: string) {
  const rows = parseCsv(text);
  let newContacts = 0;
  let newProperties = 0;
  let skipped = 0;

  const tx = db.transaction(() => {
    for (const { contact, property } of rows) {
      if (!contact.emailNormalized) {
        skipped++;
        continue; // no email → cannot group; skip
      }
      const before = db
        .prepare("SELECT 1 FROM contacts WHERE email_normalized = ?")
        .get(contact.emailNormalized);
      const contactId = upsertContact(db, contact, "csv");
      if (!before) newContacts++;
      const inserted = insertProperty(db, contactId, property);
      if (inserted) newProperties++;
      else skipped++;
    }
  });
  tx();

  return { newContacts, newProperties, skipped, totalRows: rows.length };
}

/** Add a single contact-only recipient (no properties). */
export function addManualContact(input: {
  email: string;
  name?: string;
  org?: string;
  notes?: string;
}): { id: number; created: boolean } {
  const db = getDb();
  const emailNormalized = normalizeEmail(input.email);
  if (!emailNormalized || !emailNormalized.includes("@")) {
    throw new Error("A valid email address is required.");
  }
  const existing = db
    .prepare("SELECT id FROM contacts WHERE email_normalized = ?")
    .get(emailNormalized) as { id: number } | undefined;
  if (existing) {
    return { id: existing.id, created: false };
  }
  const info = db
    .prepare(
      `INSERT INTO contacts (email_normalized, email_display, name, org, source, notes)
       VALUES (?, ?, ?, ?, 'manual', ?)`
    )
    .run(emailNormalized, input.email.trim(), input.name ?? "", input.org ?? "", input.notes ?? "");
  return { id: Number(info.lastInsertRowid), created: true };
}

/** Fetch all contacts with their grouped properties and last-send status. */
export function getContacts(): ContactWithProperties[] {
  const db = getDb();
  const contacts = db
    .prepare(
      `SELECT c.*, (
         SELECT sent_at FROM sends s WHERE s.contact_id = c.id ORDER BY s.id DESC LIMIT 1
       ) AS last_sent_at,
       (
         SELECT status FROM sends s WHERE s.contact_id = c.id ORDER BY s.id DESC LIMIT 1
       ) AS last_sent_status
       FROM contacts c
       ORDER BY (SELECT COUNT(*) FROM properties p WHERE p.contact_id = c.id) DESC,
                LOWER(COALESCE(c.name, c.email_display))`
    )
    .all() as any[];

  const propStmt = db.prepare(
    "SELECT * FROM properties WHERE contact_id = ? ORDER BY on_watch_list DESC, total_units DESC, name"
  );

  return contacts.map((c) => {
    const properties = propStmt.all(c.id) as PropertyRow[];
    const totalUnits = properties.reduce((s, p) => s + (p.total_units ?? 0), 0);
    const watchListCount = properties.filter((p) => p.on_watch_list === 1).length;
    return {
      id: c.id,
      email: c.email_display,
      name: c.name,
      org: c.org,
      title: c.title,
      phone: c.phone,
      source: c.source,
      notes: c.notes,
      propertyCount: properties.length,
      totalUnits,
      watchListCount,
      lastSentAt: c.last_sent_at ?? null,
      lastSentStatus: c.last_sent_status ?? null,
      properties,
    };
  });
}

export function getContactById(id: number): ContactWithProperties | undefined {
  return getContacts().find((c) => c.id === id);
}

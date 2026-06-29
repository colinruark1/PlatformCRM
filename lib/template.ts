import { getDb } from "./db";
import type { ContactWithProperties, PropertyRow } from "./contacts";

export interface Template {
  subject: string;
  body: string;
}

export function getTemplate(): Template {
  const db = getDb();
  const rows = db
    .prepare("SELECT key, value FROM settings WHERE key IN ('template_subject','template_body')")
    .all() as { key: string; value: string }[];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    subject: map["template_subject"] ?? "",
    body: map["template_body"] ?? "",
  };
}

export function setTemplate(t: Template) {
  const db = getDb();
  const stmt = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const tx = db.transaction(() => {
    stmt.run("template_subject", t.subject);
    stmt.run("template_body", t.body);
  });
  tx();
}

function propLine(p: PropertyRow): string {
  const loc = [p.city, p.state].filter(Boolean).join(", ");
  const bits: string[] = [];
  if (p.total_units != null) bits.push(`${p.total_units} units`);
  if (p.occupancy_pct != null) bits.push(`${p.occupancy_pct}% occupied`);
  if (p.reac_score) bits.push(`REAC ${p.reac_score}`);
  const detail = bits.length ? ` — ${bits.join(", ")}` : "";
  const name = p.name || p.property_id || "Unnamed property";
  return `• ${name}${loc ? ` (${loc})` : ""}${detail}`;
}

/** Render the merge fields for a given contact. */
export function renderTemplate(t: Template, contact: ContactWithProperties): Template {
  const props = contact.properties;
  const propertyList = props.length
    ? props.map(propLine).join("\n")
    : "(no properties on file)";

  const watchList = props.filter((p) => p.on_watch_list === 1);
  const watchListProperties = watchList.length
    ? `Note: ${watchList.length} of these are currently on the HUD watch list:\n` +
      watchList.map((p) => `• ${p.name || p.property_id}`).join("\n")
    : "";

  const vars: Record<string, string> = {
    contact_name: contact.name || contact.email || "there",
    org: contact.org || "your organization",
    email: contact.email || "",
    property_count: String(contact.propertyCount),
    property_list: propertyList,
    watch_list_properties: watchListProperties,
  };

  const apply = (s: string) =>
    s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) =>
      key in vars ? vars[key] : `{{${key}}}`
    );

  return { subject: apply(t.subject), body: apply(t.body) };
}

export const MERGE_FIELDS = [
  "contact_name",
  "org",
  "email",
  "property_count",
  "property_list",
  "watch_list_properties",
];

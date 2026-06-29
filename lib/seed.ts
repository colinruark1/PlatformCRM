import type Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { importCsv } from "./contacts";

const DEFAULT_TEMPLATE_SUBJECT =
  "Portfolio review: your {{property_count}} HUD-assisted properties";

const DEFAULT_TEMPLATE_BODY = `Hi {{contact_name}},

I'm reaching out regarding the {{property_count}} property(ies) managed by {{org}} in our records:

{{property_list}}

{{watch_list_properties}}

I'd welcome a conversation about how these properties are performing and how we can support your portfolio.

Best regards,
PlatformCRM Team`;

/** Locate the bundled source CSV (filename contains spaces/parens). */
function findBundledCsv(): string | null {
  const cwd = process.cwd();
  const files = fs.readdirSync(cwd).filter((f) => f.toLowerCase().endsWith(".csv"));
  if (files.length === 0) return null;
  // Prefer the regional assisted-living export if present.
  const preferred = files.find((f) => f.includes("Regional_Assisted_Living")) ?? files[0];
  return path.join(cwd, preferred);
}

/** On first run (empty contacts table) import the bundled CSV and set defaults. */
export function seedIfEmpty(db: Database.Database) {
  // Always ensure template defaults exist.
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  insertSetting.run("template_subject", DEFAULT_TEMPLATE_SUBJECT);
  insertSetting.run("template_body", DEFAULT_TEMPLATE_BODY);

  const count = db.prepare("SELECT COUNT(*) AS n FROM contacts").get() as { n: number };
  if (count.n > 0) return;

  const csvPath = findBundledCsv();
  if (!csvPath) {
    console.warn("[seed] No bundled CSV found; starting with empty database.");
    return;
  }
  const text = fs.readFileSync(csvPath, "utf8");
  const result = importCsv(db, text);
  console.log(
    `[seed] Imported ${result.newContacts} contacts, ${result.newProperties} properties from ${path.basename(csvPath)}`
  );
}

import { parse } from "csv-parse/sync";

/** Normalized property shape extracted from one CSV row. */
export interface ParsedProperty {
  propertyId: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  totalUnits: number | null;
  assistedUnits: number | null;
  occupancyPct: number | null;
  reacScore: string;
  reacDate: string;
  propertyCategory: string;
  clientGroupName: string;
  troubledCode: string;
  onWatchList: boolean;
  opiisRisk: string;
  sitePhone: string;
  hudProjectManager: string;
  hudHub: string;
  raw: Record<string, string>;
}

export interface ParsedContact {
  emailNormalized: string;
  emailDisplay: string;
  name: string;
  org: string;
  title: string;
  phone: string;
}

export interface ParsedRow {
  contact: ParsedContact;
  property: ParsedProperty;
}

/** Case-insensitive, whitespace-trimmed email key used for grouping. */
export function normalizeEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

function num(v: string | undefined): number | null {
  if (v === undefined) return null;
  const t = v.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function pick(row: Record<string, string>, key: string): string {
  return (row[key] ?? "").trim();
}

function buildAddress(row: Record<string, string>): string {
  const line1 = pick(row, "ADDRESS_LINE1_TEXT") || pick(row, "STD_ADDR");
  const line2 = pick(row, "ADDRESS_LINE2_TEXT");
  return [line1, line2].filter(Boolean).join(", ");
}

/**
 * Parse the raw CSV text into per-row contact+property pairs.
 * Rows with no email are kept but grouped under an empty key by the caller's
 * discretion; here we simply surface whatever the row contains.
 */
export function parseCsv(text: string): ParsedRow[] {
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: false,
  }) as Record<string, string>[];

  return records.map((row) => {
    const emailDisplay = pick(row, "MGMT_CONTACT_EMAIL_TEXT");
    const contact: ParsedContact = {
      emailNormalized: normalizeEmail(emailDisplay),
      emailDisplay,
      name: pick(row, "MGMT_CONTACT_FULL_NAME"),
      org: pick(row, "MGMT_AGENT_ORG_NAME"),
      title: pick(row, "MGMT_CONTACT_INDV_TITLE_TEXT"),
      phone: pick(row, "MGMT_CONTACT_MAIN_PHN_NBR"),
    };

    const property: ParsedProperty = {
      propertyId: pick(row, "PROPERTY_ID") || pick(row, "OBJECTID"),
      name: pick(row, "PROPERTY_NAME_TEXT"),
      address: buildAddress(row),
      city: pick(row, "STD_CITY") || pick(row, "PLACED_BASE_CITY_NAME_TEXT"),
      state: pick(row, "STD_ST"),
      zip: pick(row, "STD_ZIP5"),
      totalUnits: num(row["TOTAL_UNIT_COUNT"]),
      assistedUnits: num(row["TOTAL_ASSISTED_UNIT_COUNT"]),
      occupancyPct: num(row["PCT_OCCUPIED"]),
      reacScore: pick(row, "REAC_LAST_INSPECTION_SCORE"),
      reacDate: pick(row, "REAC_LAST_INSPECTION_DATE"),
      propertyCategory: pick(row, "PROPERTY_CATEGORY_NAME"),
      clientGroupName: pick(row, "CLIENT_GROUP_NAME"),
      troubledCode: pick(row, "TROUBLED_CODE"),
      onWatchList: pick(row, "IS_ON_WATCH_LIST_IND").toUpperCase() === "Y",
      opiisRisk: pick(row, "OPIIS_RISK_CATEGORY"),
      sitePhone: pick(row, "PROPERTY_ON_SITE_PHONE_NUMBER"),
      hudProjectManager: pick(row, "PROJECT_MANAGER_NAME_TEXT"),
      hudHub: pick(row, "HUB_NAME_TEXT"),
      raw: row,
    };

    return { contact, property };
  });
}

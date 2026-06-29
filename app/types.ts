// Client-facing shapes returned by the API (mirrors lib/contacts.ts).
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

export interface Contact {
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

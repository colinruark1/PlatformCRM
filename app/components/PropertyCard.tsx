import type { PropertyRow } from "../types";
import { AlertTriangle } from "./icons";

// HUD troubled-status code → human label + severity.
function troubledStatus(code: string | null) {
  switch ((code || "").trim().toUpperCase()) {
    case "T":
      return { label: "Troubled", danger: true };
    case "P":
      return { label: "Potentially troubled", danger: false };
    default:
      return null;
  }
}

export default function PropertyCard({ p }: { p: PropertyRow }) {
  const loc = [p.city, p.state].filter(Boolean).join(", ");
  const troubled = troubledStatus(p.troubled_code);
  return (
    <div className="prop">
      <div className="pname">{p.name || p.property_id || "Unnamed property"}</div>
      <div className="paddr">
        {[p.address, loc, p.zip].filter(Boolean).join(" · ") || "—"}
      </div>
      <div className="stats">
        <span className="stat">
          <b>{p.total_units ?? "—"}</b> <span>units</span>
        </span>
        {p.assisted_units != null && (
          <span className="stat">
            <b>{p.assisted_units}</b> <span>assisted</span>
          </span>
        )}
        <span className="stat">
          <b>{p.occupancy_pct != null ? `${p.occupancy_pct}%` : "—"}</b>{" "}
          <span>occupied</span>
        </span>
        <span className="stat">
          <b>{p.reac_score || "—"}</b> <span>REAC</span>
        </span>
        {p.opiis_risk && (
          <span className="stat">
            <b>{p.opiis_risk}</b> <span>risk</span>
          </span>
        )}
      </div>
      {(p.property_category || p.client_group_name) && (
        <div className="paddr" style={{ marginTop: 8, marginBottom: 0 }}>
          {[p.property_category, p.client_group_name].filter(Boolean).join(" · ")}
        </div>
      )}
      <div className="flags">
        {p.on_watch_list === 1 && <span className="pill watch">Watch list</span>}
        {troubled && (
          <span className={`pill ${troubled.danger ? "danger" : "watch"}`}>
            <AlertTriangle size={12} />
            {troubled.label}
          </span>
        )}
        {p.hud_project_manager && (
          <span className="pill">PM: {p.hud_project_manager}</span>
        )}
      </div>
    </div>
  );
}

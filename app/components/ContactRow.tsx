"use client";

import { useState } from "react";
import type { Contact } from "../types";
import PropertyCard from "./PropertyCard";
import { ChevronRight, Phone, Mail, Check, AlertTriangle } from "./icons";

function formatSent(iso: string | null): string | null {
  if (!iso) return null;
  // SQLite datetime('now') is UTC "YYYY-MM-DD HH:MM:SS".
  const d = new Date(iso.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ContactRow({
  contact,
  onCompose,
}: {
  contact: Contact;
  onCompose: (c: Contact) => void;
}) {
  const [open, setOpen] = useState(false);
  const sentLabel = formatSent(contact.lastSentAt);
  const sentOk = contact.lastSentStatus === "sent";

  return (
    <div className="card">
      <button
        type="button"
        className="contact-head"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={`chev${open ? " open" : ""}`} aria-hidden>
          <ChevronRight size={16} />
        </span>
        <div className="contact-main">
          <div className="contact-name">
            {contact.name || contact.email || "(no name)"}
          </div>
          <div className="contact-sub">
            {[contact.org, contact.email].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="pills">
          {contact.source === "manual" && <span className="pill manual">Manual</span>}
          <span className="pill">
            {contact.propertyCount} {contact.propertyCount === 1 ? "property" : "properties"}
          </span>
          {contact.totalUnits > 0 && (
            <span className="pill units">{contact.totalUnits} units</span>
          )}
          {contact.watchListCount > 0 && (
            <span className="pill watch">{contact.watchListCount} watch</span>
          )}
          {sentLabel && (
            <span className={`pill ${sentOk ? "sent" : "failed"}`}>
              {sentOk ? <Check size={12} /> : <AlertTriangle size={12} />}
              {sentOk ? "Sent" : "Failed"} {sentLabel}
            </span>
          )}
        </div>
      </button>

      {open && (
        <div className="contact-body">
          {contact.title && <div className="muted">{contact.title}</div>}
          {contact.phone && (
            <div className="muted icon-line">
              <Phone size={14} /> {contact.phone}
            </div>
          )}
          {contact.notes && <div className="muted">Note: {contact.notes}</div>}

          {contact.properties.length > 0 ? (
            <div className="prop-grid">
              {contact.properties.map((p) => (
                <PropertyCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <div className="muted" style={{ marginTop: 10 }}>
              No properties on file for this contact.
            </div>
          )}

          <div className="row-actions">
            <button className="primary" onClick={() => onCompose(contact)}>
              <Mail size={16} /> Preview &amp; send email
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

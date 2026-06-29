"use client";

import { useState } from "react";
import { X, Plus } from "./icons";

export default function AddContactModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (msg: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [org, setOrg] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, org, notes }),
      });
      const d = await res.json();
      if (!res.ok) {
        setErr(d.error || "Failed to add contact.");
      } else {
        onAdded(d.created ? `Added ${email}` : `${email} already exists`);
      }
    } catch (e: any) {
      setErr(e.message ?? "Failed to add contact.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Add contact</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="content">
          <label>Email *</label>
          <input
            value={email}
            type="email"
            placeholder="name@example.com"
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="field-row">
            <div>
              <label>Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label>Organization</label>
              <input value={org} onChange={(e) => setOrg(e.target.value)} />
            </div>
          </div>
          <label>Notes</label>
          <textarea
            value={notes}
            rows={3}
            style={{ minHeight: 70 }}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="hint">
            Contact-only recipient — no properties attached. It still receives the
            shared email template.
          </div>
          {err && <div className="status-msg err" style={{ marginTop: 10 }}>{err}</div>}
        </div>
        <footer>
          <span className="muted">Grouped case-insensitively by email.</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={busy || !email.includes("@")}
              onClick={submit}
            >
              {!busy && <Plus size={16} />}
              {busy ? "Adding…" : "Add contact"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

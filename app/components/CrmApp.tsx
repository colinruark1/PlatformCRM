"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Contact } from "../types";
import ContactRow from "./ContactRow";
import EmailPreviewModal from "./EmailPreviewModal";
import AddContactModal from "./AddContactModal";
import TemplateModal from "./TemplateModal";
import { Search, Plus, Upload, FileText } from "./icons";

type Filter = "all" | "watch" | "unsent";

export default function CrmApp() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [compose, setCompose] = useState<Contact | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/contacts");
    const d = await res.json();
    setContacts(d.contacts || []);
    setSmtpConfigured(!!d.smtpConfigured);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function showFlash(msg: string) {
    setFlash(msg);
    setTimeout(() => setFlash(null), 4000);
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) {
        showFlash(d.error || "Upload failed.");
      } else {
        showFlash(
          `Imported: +${d.newContacts} contacts, +${d.newProperties} properties, ${d.skipped} skipped.`
        );
        await load();
      }
    } finally {
      setUploading(false);
    }
  }

  const totals = useMemo(() => {
    const props = contacts.reduce((s, c) => s + c.propertyCount, 0);
    return { contacts: contacts.length, props };
  }, [contacts]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filter === "watch" && c.watchListCount === 0) return false;
      if (filter === "unsent" && c.lastSentStatus === "sent") return false;
      if (!q) return true;
      return (
        (c.name || "").toLowerCase().includes(q) ||
        (c.org || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q)
      );
    });
  }, [contacts, query, filter]);

  // Keep the open compose modal in sync with refreshed data (e.g. sent badge).
  const composeLive = compose
    ? contacts.find((c) => c.id === compose.id) || compose
    : null;

  return (
    <div className="container">
      <header className="app">
        <div>
          <h1>PlatformCRM</h1>
          <div className="sub">
            HUD multifamily owner outreach — grouped by management contact
          </div>
        </div>
        <div className="sub">
          {loading
            ? "Loading…"
            : `${totals.contacts} contacts · ${totals.props} properties`}
        </div>
      </header>

      {!loading && !smtpConfigured && (
        <div className="banner">
          SMTP is not configured. Copy <code>.env.example</code> to{" "}
          <code>.env</code>, fill in your SMTP credentials, and restart{" "}
          <code>npm run dev</code> to enable sending. You can still preview emails.
        </div>
      )}

      {flash && <div className="banner" style={{ color: "var(--text)" }}>{flash}</div>}

      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} />
          <input
            className="search"
            placeholder="Search name, org, or email…"
            aria-label="Search contacts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          value={filter}
          aria-label="Filter contacts"
          style={{ width: "auto" }}
          onChange={(e) => setFilter(e.target.value as Filter)}
        >
          <option value="all">All contacts</option>
          <option value="watch">On watch list</option>
          <option value="unsent">Not yet emailed</option>
        </select>
        <button onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add contact
        </button>
        <button onClick={() => setShowTemplate(true)}>
          <FileText size={16} /> Edit template
        </button>
        <button disabled={uploading} onClick={() => fileInput.current?.click()}>
          <Upload size={16} /> {uploading ? "Importing…" : "Upload CSV"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          style={{ display: "none" }}
          onChange={onUpload}
        />
      </div>

      {loading ? (
        <div className="muted">Loading contacts…</div>
      ) : visible.length === 0 ? (
        <div className="muted">No contacts match.</div>
      ) : (
        visible.map((c) => (
          <ContactRow key={c.id} contact={c} onCompose={setCompose} />
        ))
      )}

      {composeLive && (
        <EmailPreviewModal
          contact={composeLive}
          smtpConfigured={smtpConfigured}
          onClose={() => setCompose(null)}
          onSent={load}
        />
      )}
      {showAdd && (
        <AddContactModal
          onClose={() => setShowAdd(false)}
          onAdded={(msg) => {
            setShowAdd(false);
            showFlash(msg);
            load();
          }}
        />
      )}
      {showTemplate && <TemplateModal onClose={() => setShowTemplate(false)} />}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "./icons";

export default function TemplateModal({ onClose }: { onClose: () => void }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [fields, setFields] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/template")
      .then((r) => r.json())
      .then((d) => {
        setSubject(d.template.subject);
        setBody(d.template.body);
        setFields(d.mergeFields || []);
        setLoading(false);
      });
  }, []);

  function insertField(f: string) {
    const token = `{{${f}}}`;
    const el = bodyRef.current;
    if (!el) {
      setBody((b) => b + token);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    setBody((b) => b.slice(0, start) + token + b.slice(end));
  }

  async function save() {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/template", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, body }),
      });
      if (res.ok) setStatus("Saved.");
      else setStatus("Save failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Email template</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="content">
          {loading ? (
            <div className="muted">Loading…</div>
          ) : (
            <>
              <label>Subject</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} />
              <label>Body</label>
              <textarea
                ref={bodyRef}
                value={body}
                rows={16}
                onChange={(e) => setBody(e.target.value)}
              />
              <label>Merge fields (click to insert)</label>
              <div className="merge-fields">
                {fields.map((f) => (
                  <code key={f} onClick={() => insertField(f)}>
                    {`{{${f}}}`}
                  </code>
                ))}
              </div>
            </>
          )}
        </div>
        <footer>
          <span className={status === "Saved." ? "status-msg ok" : "muted"}>
            {status || "Applies to all contacts."}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="ghost" onClick={onClose}>
              Close
            </button>
            <button className="primary" disabled={busy || loading} onClick={save}>
              {busy ? "Saving…" : "Save template"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

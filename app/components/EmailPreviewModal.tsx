"use client";

import { useEffect, useState } from "react";
import type { Contact } from "../types";
import { X, Mail } from "./icons";

export default function EmailPreviewModal({
  contact,
  smtpConfigured,
  onClose,
  onSent,
}: {
  contact: Contact;
  smtpConfigured: boolean;
  onClose: () => void;
  onSent: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/preview?contactId=${contact.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.rendered) {
          setSubject(d.rendered.subject);
          setBody(d.rendered.body);
        }
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [contact.id]);

  async function send() {
    setSending(true);
    setStatus(null);
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId: contact.id, subject, body }),
      });
      const d = await res.json();
      if (res.ok && d.status === "sent") {
        setStatus({ ok: true, msg: `Sent to ${contact.email}` });
        onSent();
      } else {
        setStatus({ ok: false, msg: d.error || "Send failed." });
      }
    } catch (e: any) {
      setStatus({ ok: false, msg: e.message ?? "Send failed." });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Email — {contact.name || contact.email}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="content">
          <div className="muted">To: {contact.email}</div>
          {loading ? (
            <div className="muted" style={{ marginTop: 16 }}>
              Rendering template…
            </div>
          ) : (
            <>
              <label>Subject</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} />
              <label>Body</label>
              <textarea
                value={body}
                rows={16}
                onChange={(e) => setBody(e.target.value)}
              />
              <div className="hint">
                Edits here apply to this email only. Change the shared template from
                the “Edit template” button.
              </div>
            </>
          )}
        </div>
        <footer>
          <div className="status-msg">
            {!smtpConfigured && (
              <span className="muted">
                SMTP not configured — set SMTP_* in .env to enable sending.
              </span>
            )}
            {status && (
              <span className={status.ok ? "status-msg ok" : "status-msg err"}>
                {status.msg}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="ghost" onClick={onClose}>
              Close
            </button>
            <button
              className="primary"
              disabled={loading || sending || !smtpConfigured || !contact.email}
              onClick={send}
            >
              {!sending && <Mail size={16} />}
              {sending
                ? "Sending…"
                : contact.lastSentStatus === "sent"
                ? "Send again"
                : "Send email"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

# PlatformCRM

A local CRM for HUD multifamily owner outreach. It ingests the property CSV, groups every
property under its **management contact** (by email, case-insensitive), lets you expand each
contact to review the key facts about their properties, and lets you **preview and send a
personalized email per contact over SMTP**.

Built with Next.js (App Router, TypeScript) + SQLite. Email is sent via Nodemailer using SMTP
credentials from a `.env` file.

## Quick start

```bash
npm install
cp .env.example .env     # then fill in your SMTP credentials (optional until you want to send)
npm run dev              # http://localhost:3000
```

On first launch the app auto-seeds its database from the bundled CSV
(`MULTIFAMILY_PROPERTIES_…Regional_Assisted_Living.csv`): **174 properties → 73 contacts**.
Without SMTP configured the app still runs — you can browse, group, and preview emails; the
**Send** button is disabled until SMTP is set.

## SMTP configuration (`.env`)

| Variable      | Description                                                        |
|---------------|--------------------------------------------------------------------|
| `SMTP_HOST`   | SMTP server host (e.g. `smtp.gmail.com`). Sending is off until set. |
| `SMTP_PORT`   | `587` (STARTTLS), `465` (SSL), or `2525`.                          |
| `SMTP_SECURE` | `true` only for port 465; otherwise `false`.                       |
| `SMTP_USER`   | Login username (often your full email).                            |
| `SMTP_PASS`   | Password / app password (Gmail requires an App Password).          |
| `SMTP_FROM`   | `From:` header, e.g. `PlatformCRM <you@example.com>`.              |

Restart `npm run dev` after editing `.env`.

**Tip:** to test sending without a real inbox, create a free throwaway account at
[ethereal.email](https://ethereal.email) and use its SMTP host/port/user/pass — messages are
captured (not actually delivered) and viewable in the Ethereal web UI.

## Features

- **Grouping by email** — `colinruark@gmail.com` and `Colinruark@gmail.com` are one contact.
  Contacts are sorted by portfolio size.
- **Expandable property detail** — each contact expands to property cards showing units,
  assisted units, occupancy %, REAC inspection score, OPIIS risk, watch-list/troubled flags,
  category, and the HUD project manager.
- **Editable email template with merge fields** — one shared template (Edit template) filled
  per contact; editable per-email in the preview before sending. Fields: `{{contact_name}}`,
  `{{org}}`, `{{email}}`, `{{property_count}}`, `{{property_list}}`, `{{watch_list_properties}}`.
- **Send via SMTP + sent tracking** — every send is recorded; the contact shows a
  `Sent ✓ <date>` badge and the button becomes “Send again”.
- **Add a single contact** — contact-only recipient (name/email/org/notes), still receives the
  template.
- **Upload an additional CSV** — appends and merges by email: new properties fold into existing
  contacts, duplicate `PROPERTY_ID`s are skipped.
- **Search & filter** — by name/org/email; filter to watch-list or not-yet-emailed contacts.

## How it works

```
lib/db.ts        SQLite connection + schema (contacts, properties, sends, settings)
lib/csv.ts       CSV parsing, row→property mapping, email normalization
lib/contacts.ts  grouping, append/merge import, manual add, queries
lib/template.ts  template storage + merge-field rendering
lib/mailer.ts    Nodemailer transport from .env
lib/seed.ts      one-time import of the bundled CSV on first run
app/api/*        contacts, preview, send, template, upload routes
app/components/* CRM UI (list, expandable cards, email/add/template modals)
```

The SQLite database lives at `data/crm.db` (gitignored). Delete it to re-seed from scratch.

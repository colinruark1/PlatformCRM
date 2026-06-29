import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getContactById } from "@/lib/contacts";
import { sendEmail, isConfigured } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { contactId, subject, body } = await req.json();
    const contact = getContactById(Number(contactId));
    if (!contact) {
      return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    }
    if (!contact.email) {
      return NextResponse.json({ error: "Contact has no email address." }, { status: 400 });
    }
    if (!isConfigured()) {
      return NextResponse.json(
        { error: "SMTP is not configured. Add SMTP_HOST and related vars to your .env file." },
        { status: 400 }
      );
    }

    const db = getDb();
    try {
      const result = await sendEmail({ to: contact.email, subject, body });
      const info = db
        .prepare(
          "INSERT INTO sends (contact_id, subject, body, status) VALUES (?, ?, ?, 'sent')"
        )
        .run(contact.id, subject, body);
      const sent = db
        .prepare("SELECT sent_at FROM sends WHERE id = ?")
        .get(info.lastInsertRowid) as { sent_at: string };
      return NextResponse.json({
        status: "sent",
        messageId: result.messageId,
        sentAt: sent.sent_at,
      });
    } catch (sendErr: any) {
      db.prepare(
        "INSERT INTO sends (contact_id, subject, body, status, error) VALUES (?, ?, ?, 'failed', ?)"
      ).run(contact.id, subject, body, String(sendErr?.message ?? sendErr));
      return NextResponse.json(
        { status: "failed", error: String(sendErr?.message ?? sendErr) },
        { status: 502 }
      );
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to send" }, { status: 400 });
  }
}

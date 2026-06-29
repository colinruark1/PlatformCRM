import { NextResponse } from "next/server";
import { getContacts, addManualContact } from "@/lib/contacts";
import { isConfigured } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function GET() {
  const contacts = getContacts();
  return NextResponse.json({ contacts, smtpConfigured: isConfigured() });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = addManualContact({
      email: body.email,
      name: body.name,
      org: body.org,
      notes: body.notes,
    });
    return NextResponse.json(result, { status: result.created ? 201 : 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to add contact" }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { getContactById } from "@/lib/contacts";
import { getTemplate, renderTemplate } from "@/lib/template";

export const dynamic = "force-dynamic";

/** Render the current template for a contact: /api/preview?contactId=123 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const contactId = Number(searchParams.get("contactId"));
  if (!contactId) {
    return NextResponse.json({ error: "contactId is required." }, { status: 400 });
  }
  const contact = getContactById(contactId);
  if (!contact) {
    return NextResponse.json({ error: "Contact not found." }, { status: 404 });
  }
  const rendered = renderTemplate(getTemplate(), contact);
  return NextResponse.json({ contact: { id: contact.id, email: contact.email }, rendered });
}

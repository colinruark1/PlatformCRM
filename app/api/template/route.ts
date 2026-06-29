import { NextResponse } from "next/server";
import { getTemplate, setTemplate, MERGE_FIELDS } from "@/lib/template";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ template: getTemplate(), mergeFields: MERGE_FIELDS });
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (typeof body.subject !== "string" || typeof body.body !== "string") {
      return NextResponse.json({ error: "subject and body are required." }, { status: 400 });
    }
    setTemplate({ subject: body.subject, body: body.body });
    return NextResponse.json({ template: getTemplate() });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Failed to save template" }, { status: 400 });
  }
}

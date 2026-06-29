import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { importCsv } from "@/lib/contacts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }
    const text = await (file as File).text();
    if (!text.trim()) {
      return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
    }
    const db = getDb();
    const result = importCsv(db, text);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message ?? "Failed to import CSV" },
      { status: 400 }
    );
  }
}

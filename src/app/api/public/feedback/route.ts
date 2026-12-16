import { NextResponse, type NextRequest } from "next/server";
import { allowFeedbackAttempt, submitFeedback } from "@/lib/server/feedback";

/** POST { slug, rating, comment?, guestName?, stayRef? } — a guest's feedback from the welcome-card QR code. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allowFeedbackAttempt(ip)) {
    return NextResponse.json({ error: "Too many messages. Please try again later." }, { status: 429 });
  }
  const r = await submitFeedback(body);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}

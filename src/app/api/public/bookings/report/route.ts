import { NextResponse, type NextRequest } from "next/server";
import { allowBookingAttempt, reportManualPayment } from "@/lib/server/booking";

/** POST { ref, t, code, paidFrom } — the guest says they've paid by Lipa Namba or bank transfer. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { ref?: string; t?: string; code?: string; paidFrom?: string };
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allowBookingAttempt(ip)) {
    return NextResponse.json({ error: "Too many attempts. Please wait a while or contact us." }, { status: 429 });
  }
  const r = await reportManualPayment(String(body.ref ?? ""), String(body.t ?? ""), body.code, body.paidFrom);
  if ("error" in r && r.error) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}

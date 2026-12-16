import { NextResponse, type NextRequest } from "next/server";
import { HOLD_COOKIE, allowBookingAttempt, holdCookieOptions, holdCookieValue, retryPayment } from "@/lib/server/booking";
import { secureCookies } from "@/lib/server/auth";
import { siteBaseUrl } from "@/lib/server/payments";

/** POST { ref, t } — starts a fresh card payment for an unpaid website booking. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { ref?: string; t?: string };
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allowBookingAttempt(ip)) {
    return NextResponse.json({ error: "Too many attempts. Please wait a while or contact us." }, { status: 429 });
  }
  const ref = String(body.ref ?? "");
  const t = String(body.t ?? "");
  const baseUrl = siteBaseUrl(req.nextUrl.origin);
  if (!baseUrl) return NextResponse.json({ error: "Online booking isn't set up yet. Please contact us to book." }, { status: 503 });
  const r = await retryPayment(ref, t, baseUrl);
  if ("error" in r && r.error) return NextResponse.json({ error: r.error }, { status: 409 });
  const res = NextResponse.json(r);
  res.cookies.set(HOLD_COOKIE, holdCookieValue(ref, t), holdCookieOptions(secureCookies(req)));
  return res;
}

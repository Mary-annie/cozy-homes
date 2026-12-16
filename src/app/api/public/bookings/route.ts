import { NextResponse, type NextRequest } from "next/server";
import {
  HOLD_COOKIE,
  allowBookingAttempt,
  createWebsiteBooking,
  holdCookieOptions,
  holdCookieValue,
  parseHoldCookie,
  validateGuest,
} from "@/lib/server/booking";
import { secureCookies } from "@/lib/server/auth";
import { siteBaseUrl } from "@/lib/server/payments";

/** Creates a held booking and returns the card-payment page to send the guest to. */
export async function POST(req: NextRequest) {
  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!raw) return NextResponse.json({ error: "Something was missing from the form. Please try again." }, { status: 400 });

  const { input, error } = validateGuest(raw);
  if (!input) return NextResponse.json({ error }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allowBookingAttempt(ip)) {
    return NextResponse.json(
      { error: "Too many booking attempts from this connection. Please wait 30 minutes or contact us." },
      { status: 429 },
    );
  }

  const baseUrl = siteBaseUrl(req.nextUrl.origin);
  if (!baseUrl) return NextResponse.json({ error: "Online booking isn't set up yet. Please contact us to book." }, { status: 503 });
  const previous = parseHoldCookie(req.cookies.get(HOLD_COOKIE)?.value);
  const result = await createWebsiteBooking(input, baseUrl, previous);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 409 });

  const res = NextResponse.json({ redirectUrl: result.redirectUrl, reference: result.reference });
  res.cookies.set(HOLD_COOKIE, holdCookieValue(result.reference, result.token), holdCookieOptions(secureCookies(req)));
  return res;
}

import { NextResponse, type NextRequest } from "next/server";
import { HOLD_COOKIE, availabilityFor, parseHoldCookie } from "@/lib/server/booking";

/** GET ?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&guests=2 → { [propertyId]: { ok, error, total, nights } } */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const checkIn = q.get("checkIn") ?? "";
  const checkOut = q.get("checkOut") ?? "";
  const guests = Math.max(1, Math.min(30, Number(q.get("guests")) || 1));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
    return NextResponse.json({ error: "Choose your dates." }, { status: 400 });
  }
  const hold = parseHoldCookie(req.cookies.get(HOLD_COOKIE)?.value);
  return NextResponse.json({ results: await availabilityFor(checkIn, checkOut, guests, hold) });
}

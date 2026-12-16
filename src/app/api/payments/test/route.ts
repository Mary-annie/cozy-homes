import { NextResponse, type NextRequest } from "next/server";
import { applyPaymentResult, findGuestBooking } from "@/lib/server/booking";
import { paymentConfig } from "@/lib/server/payments";

/** Test mode only: simulates the card result for a held booking. */
export async function POST(req: NextRequest) {
  if (paymentConfig().provider !== "test") {
    return NextResponse.json({ error: "Test payments are switched off." }, { status: 404 });
  }
  const body = (await req.json().catch(() => ({}))) as { ref?: string; t?: string; outcome?: string };
  const found = await findGuestBooking(String(body.ref ?? ""), String(body.t ?? ""));
  if (!found || found.booking.payment?.provider !== "test") {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  await applyPaymentResult(found.booking.id, {
    status: body.outcome === "fail" ? "failed" : "paid",
    method: body.outcome === "fail" ? undefined : "Test card",
    confirmationCode: body.outcome === "fail" ? undefined : `TEST-${Date.now().toString(36).toUpperCase()}`,
  });
  return NextResponse.json({ ok: true });
}

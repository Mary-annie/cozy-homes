import { NextResponse, type NextRequest } from "next/server";
import { refreshPayment } from "@/lib/server/booking";

/**
 * Pesapal calls this URL whenever a payment changes. The notification itself
 * carries no status, so we always ask Pesapal for the real result before
 * updating the booking (nobody can fake a payment by calling this URL).
 */
async function handle(params: URLSearchParams) {
  const trackingId = params.get("OrderTrackingId") ?? params.get("orderTrackingId") ?? "";
  const merchantRef = params.get("OrderMerchantReference") ?? "";
  const type = params.get("OrderNotificationType") ?? "IPNCHANGE";
  let ok = false;
  if (trackingId) {
    const b = await refreshPayment((x) => x.payment?.trackingId === trackingId);
    ok = Boolean(b);
  }
  return NextResponse.json(
    {
      orderNotificationType: type,
      orderTrackingId: trackingId,
      orderMerchantReference: merchantRef,
      status: ok ? 200 : 500,
    },
    { status: ok ? 200 : 404 },
  );
}

export async function GET(req: NextRequest) {
  return handle(req.nextUrl.searchParams);
}

export async function POST(req: NextRequest) {
  const ct = req.headers.get("content-type") ?? "";
  let params = new URLSearchParams(req.nextUrl.searchParams);
  if (ct.includes("application/json")) {
    const body = (await req.json().catch(() => ({}))) as Record<string, string>;
    params = new URLSearchParams({ ...Object.fromEntries(params), ...body });
  } else if (ct.includes("form")) {
    const form = await req.formData().catch(() => null);
    form?.forEach((v, k) => params.set(k, String(v)));
  }
  return handle(params);
}

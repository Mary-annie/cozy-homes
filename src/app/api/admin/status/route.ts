import { NextResponse, type NextRequest } from "next/server";
import { adminPassword, requireAdmin } from "@/lib/server/auth";
import { emailEnabled } from "@/lib/server/mailer";
import { paymentConfig, pesapalHealth, publicBaseUrl } from "@/lib/server/payments";

/** What's switched on in the server's environment (shown in Settings). */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const pay = paymentConfig();
  const siteUrl = publicBaseUrl(req.nextUrl.origin);
  return NextResponse.json({
    payment: pay,
    pesapalEnv: process.env.PESAPAL_ENV || "sandbox",
    // live check: Pesapal accepts the keys, and can reach the notification address
    pesapal: pay.provider === "pesapal" ? await pesapalHealth(siteUrl) : null,
    email: emailEnabled(),
    passwordSet: Boolean(adminPassword()),
    siteUrl,
  });
}

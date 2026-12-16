import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { secureCookies } from "@/lib/server/auth";
import { STATE_COOKIE, authUrl, gmailConfig } from "@/lib/server/gmail";

/** Starts the Google sign-in flow (read-only Gmail access). */
export async function GET(req: NextRequest) {
  const cfg = gmailConfig(req.nextUrl.origin);
  if (!cfg.configured) {
    return NextResponse.redirect(new URL("/admin/notifications?gmail=not-configured", req.url));
  }
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authUrl(cfg, state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(req),
    path: "/",
    maxAge: 600,
  });
  return res;
}

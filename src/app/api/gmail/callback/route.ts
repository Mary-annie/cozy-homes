import { NextResponse, type NextRequest } from "next/server";
import { secureCookies } from "@/lib/server/auth";
import {
  SESSION_COOKIE,
  STATE_COOKIE,
  emailFromIdToken,
  exchangeCode,
  gmailConfig,
  sealSession,
} from "@/lib/server/gmail";

/** Google redirects here after the owner approves access. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`/admin/notifications?gmail=${status}`, req.url));
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  if (url.searchParams.get("error")) return back("denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get(STATE_COOKIE)?.value) return back("invalid-state");

  const cfg = gmailConfig(url.origin);
  try {
    const tokens = await exchangeCode(cfg, code);
    if (!tokens.refresh_token) return back("no-refresh-token");
    const res = back("connected");
    res.cookies.set(
      SESSION_COOKIE,
      sealSession({
        refreshToken: tokens.refresh_token,
        email: emailFromIdToken(tokens.id_token),
        connectedAt: new Date().toISOString(),
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: secureCookies(req),
        path: "/",
        maxAge: 60 * 60 * 24 * 180, // 180 days
      },
    );
    return res;
  } catch {
    return back("error");
  }
}

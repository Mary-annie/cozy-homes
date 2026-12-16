import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, gmailConfig, openSession, revokeToken } from "@/lib/server/gmail";

export async function POST(req: NextRequest) {
  const cfg = gmailConfig(req.nextUrl.origin);
  const session = cfg.configured ? openSession(req.cookies.get(SESSION_COOKIE)?.value) : null;
  if (session) await revokeToken(session.refreshToken);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

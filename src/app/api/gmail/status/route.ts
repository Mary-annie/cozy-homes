import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, gmailConfig, openSession } from "@/lib/server/gmail";

export async function GET(req: NextRequest) {
  const cfg = gmailConfig(req.nextUrl.origin);
  const session = cfg.configured ? openSession(req.cookies.get(SESSION_COOKIE)?.value) : null;
  return NextResponse.json({
    configured: cfg.configured,
    connected: Boolean(session),
    email: session?.email ?? null,
    connectedAt: session?.connectedAt ?? null,
  });
}

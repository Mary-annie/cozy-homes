import { NextResponse, type NextRequest } from "next/server";
import { parseEmail } from "@/lib/email-parser";
import {
  SESSION_COOKIE,
  fetchEmails,
  gmailConfig,
  openSession,
  refreshAccessToken,
} from "@/lib/server/gmail";

/**
 * Reads recent booking-platform and bill emails and returns them as
 * parsed notifications. Query: ?days=30&senders=a@x.com,b@y.com
 */
export async function GET(req: NextRequest) {
  const cfg = gmailConfig(req.nextUrl.origin);
  if (!cfg.configured) return NextResponse.json({ error: "not-configured" }, { status: 400 });
  const session = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "not-connected" }, { status: 401 });

  const days = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 30));
  const extraSenders = (req.nextUrl.searchParams.get("senders") ?? "").split(",").filter(Boolean).slice(0, 20);

  try {
    const accessToken = await refreshAccessToken(cfg, session.refreshToken);
    const emails = await fetchEmails(accessToken, { days, extraSenders, max: 60 });
    const items = emails.map((e) => parseEmail(e, extraSenders)).filter((n) => n.kind !== "other");
    return NextResponse.json({ email: session.email, fetched: emails.length, items });
  } catch (e) {
    const revoked = (e as { revoked?: boolean }).revoked;
    const res = NextResponse.json(
      { error: revoked ? "access-revoked" : "gmail-error", message: (e as Error).message },
      { status: revoked ? 401 : 502 },
    );
    if (revoked) res.cookies.delete(SESSION_COOKIE);
    return res;
  }
}

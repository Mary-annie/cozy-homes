import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_COOKIE,
  adminPassword,
  authConfigProblem,
  authDisabled,
  checkPassword,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/server/auth";

/*
 * Slow down password guessing: max 8 failed attempts per IP per 15 minutes,
 * and at most 100 failed attempts in total per 15 minutes (the IP comes from a
 * header a determined attacker can change, so the total is the real backstop).
 */
const WINDOW = 15 * 60_000;
const PER_IP = 8;
const TOTAL = 100;
const attempts = new Map<string, { n: number; until: number }>();
let total = { n: 0, until: 0 };

function prune(now: number) {
  if (attempts.size < 5_000) return;
  for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  if (attempts.size >= 5_000) attempts.clear();
}

export async function GET() {
  return NextResponse.json({ passwordSet: Boolean(adminPassword()), open: authDisabled() });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if ((a && a.until > now && a.n >= PER_IP) || (total.until > now && total.n >= TOTAL)) {
    return NextResponse.json({ error: "Too many attempts. Wait 15 minutes and try again." }, { status: 429 });
  }
  const problem = !adminPassword()
    ? "No admin password is set. Add ADMIN_PASSWORD to .env.local and restart the app."
    : authConfigProblem();
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as { password?: unknown };
  const token = typeof body.password === "string" && checkPassword(body.password) ? createSessionToken() : null;
  if (!token) {
    prune(now);
    attempts.set(ip, { n: (a && a.until > now ? a.n : 0) + 1, until: now + WINDOW });
    total = total.until > now ? { n: total.n + 1, until: total.until } : { n: 1, until: now + WINDOW };
    return NextResponse.json({ error: "That password isn't right." }, { status: 401 });
  }
  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, sessionCookieOptions(req));
  return res;
}

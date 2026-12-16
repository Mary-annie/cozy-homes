import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Portal login: a single owner password (ADMIN_PASSWORD) and a signed,
 * httpOnly session cookie. Used by proxy.ts and by every admin API route.
 *
 * Production fails closed: without a strong ADMIN_PASSWORD and SESSION_SECRET
 * nobody can log in and no session cookie is accepted.
 */
export const ADMIN_COOKIE = "ch_admin";
const SESSION_DAYS = 30;
export const MIN_PASSWORD_LENGTH = 12;
export const MIN_SECRET_LENGTH = 32;

const isProd = () => process.env.NODE_ENV === "production";

export function adminPassword(): string | null {
  return process.env.ADMIN_PASSWORD || null;
}

/** Without a password the portal is open only while developing locally. */
export function authDisabled(): boolean {
  return !adminPassword() && !isProd();
}

/** Why the portal can't be logged into right now (production only), or null when it's set up properly. */
export function authConfigProblem(): string | null {
  if (!isProd()) return null;
  const pw = adminPassword();
  if (!pw) return "No admin password is set. Add ADMIN_PASSWORD to the server's environment and restart the app.";
  if (pw.length < MIN_PASSWORD_LENGTH) return `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters. Change it and restart the app.`;
  if ((process.env.SESSION_SECRET ?? "").length < MIN_SECRET_LENGTH) {
    return `SESSION_SECRET must be a random string of at least ${MIN_SECRET_LENGTH} characters. Set it and restart the app.`;
  }
  return null;
}

/**
 * Signing key for session cookies. It includes the admin password, so changing
 * ADMIN_PASSWORD signs out every existing session. Null means "accept nothing".
 */
function signingKey(): Buffer | null {
  if (authConfigProblem()) return null;
  const secret = process.env.SESSION_SECRET || (isProd() ? "" : "dev-only-secret");
  if (!secret) return null;
  return createHash("sha256").update(`${secret}\0${adminPassword() ?? ""}`).digest();
}

function sign(payload: string, key: Buffer) {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

/** Constant-time string comparison, for secrets and tokens. */
export function safeEqual(a: string | undefined | null, b: string | undefined | null): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function createSessionToken(): string | null {
  const key = signingKey();
  if (!key) return null;
  const exp = Date.now() + SESSION_DAYS * 86_400_000;
  const payload = `v1.${exp}`;
  return `${payload}.${sign(payload, key)}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  const key = signingKey();
  if (!token || !key) return false;
  const i = token.lastIndexOf(".");
  if (i < 0) return false;
  const payload = token.slice(0, i);
  if (!safeEqual(token.slice(i + 1), sign(payload, key))) return false;
  const exp = Number(payload.split(".")[1]);
  return Number.isFinite(exp) && exp > Date.now();
}

export function checkPassword(input: string): boolean {
  const pw = adminPassword();
  if (!pw || authConfigProblem()) return false;
  return safeEqual(input, pw);
}

export function isAdmin(req: NextRequest): boolean {
  if (authDisabled()) return true;
  return verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value);
}

/** Returns a 401 response for API routes when the caller isn't logged in, otherwise null. */
export function requireAdmin(req: NextRequest): NextResponse | null {
  if (isAdmin(req)) return null;
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

/** Cookies are always Secure in production (the site must be served over https). */
export function secureCookies(req: NextRequest) {
  return isProd() || req.nextUrl.protocol === "https:";
}

export function sessionCookieOptions(req: NextRequest) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: secureCookies(req),
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  };
}

/**
 * Blocks cross-site requests that change things (CSRF). Browsers always send
 * Origin on POST/PUT/PATCH/DELETE; it must be this site. Requests without an
 * Origin (curl, server-to-server) carry no browser cookies, so they're allowed
 * through to the normal login check.
 */
export function isCrossSiteWrite(req: NextRequest): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return false;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return true;
  }
  const allowed = new Set([req.nextUrl.host, req.headers.get("host") ?? ""]);
  const forwarded = req.headers.get("x-forwarded-host")?.split(",")[0].trim();
  if (forwarded) allowed.add(forwarded);
  try {
    if (process.env.PUBLIC_BASE_URL) allowed.add(new URL(process.env.PUBLIC_BASE_URL).host);
  } catch {
    /* ignore a malformed PUBLIC_BASE_URL here */
  }
  return !allowed.has(host);
}

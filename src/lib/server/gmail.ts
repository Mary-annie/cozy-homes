import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { RawEmail } from "../email-parser";

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const SESSION_COOKIE = "ch_gmail";
export const STATE_COOKIE = "ch_gmail_state";

export function gmailConfig(origin: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${origin}/api/gmail/callback`;
  return {
    configured: Boolean(clientId && clientSecret),
    clientId: clientId ?? "",
    clientSecret: clientSecret ?? "",
    redirectUri,
  };
}

/* ------------------------------------------------------------------ */
/* Encrypted session cookie (AES-256-GCM)                              */
/* The refresh token never reaches the browser's JavaScript: it lives  */
/* in an httpOnly cookie, encrypted with SESSION_SECRET.               */
/* ------------------------------------------------------------------ */
function key(): Buffer {
  const secret = process.env.SESSION_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return createHash("sha256").update(secret).digest();
}

export interface GmailSession {
  refreshToken: string;
  email: string;
  connectedAt: string;
}

export function sealSession(s: GmailSession): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(s), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64url");
}

export function openSession(token: string | undefined): GmailSession | null {
  if (!token) return null;
  try {
    const buf = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    const dec = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]);
    return JSON.parse(dec.toString("utf8")) as GmailSession;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Google OAuth                                                        */
/* ------------------------------------------------------------------ */
export function authUrl(cfg: ReturnType<typeof gmailConfig>, state: string) {
  const p = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: `${GMAIL_SCOPE} openid email`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export async function exchangeCode(cfg: ReturnType<typeof gmailConfig>, code: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Token exchange failed (${res.status})`);
  return (await res.json()) as { access_token: string; refresh_token?: string; id_token?: string };
}

export async function refreshAccessToken(cfg: ReturnType<typeof gmailConfig>, refreshToken: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const err = new Error(`Token refresh failed (${res.status})`) as Error & { revoked?: boolean };
    err.revoked = res.status === 400 || res.status === 401;
    throw err;
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

export async function revokeToken(token: string) {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => {});
}

export function emailFromIdToken(idToken?: string): string {
  if (!idToken) return "";
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return payload.email ?? "";
  } catch {
    return "";
  }
}

/* ------------------------------------------------------------------ */
/* Gmail API                                                           */
/* ------------------------------------------------------------------ */
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Default senders: booking platforms + common utility / service keywords. */
export const DEFAULT_QUERY =
  "(from:airbnb.com OR from:booking.com OR from:vrbo.com OR from:expedia.com OR from:homeaway.com " +
  'OR subject:(bill OR invoice OR statement OR "payment due" OR LUKU OR reservation OR booking))';

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}
interface GmailMessage {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart & { headers?: { name: string; value: string }[] };
}

function decode(data?: string) {
  return data ? Buffer.from(data, "base64url").toString("utf8") : "";
}

function htmlToText(html: string) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&ndash;|&mdash;/g, "–")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function extractText(part?: GmailPart): string {
  if (!part) return "";
  const plain: string[] = [];
  const html: string[] = [];
  const walk = (p: GmailPart) => {
    if (p.mimeType === "text/plain" && p.body?.data) plain.push(decode(p.body.data));
    else if (p.mimeType === "text/html" && p.body?.data) html.push(decode(p.body.data));
    p.parts?.forEach(walk);
  };
  walk(part);
  if (plain.length) return plain.join("\n");
  return htmlToText(html.join("\n"));
}

export async function fetchEmails(
  accessToken: string,
  opts: { days: number; extraSenders: string[]; max: number },
): Promise<RawEmail[]> {
  const extra = opts.extraSenders
    .map((s) => s.trim())
    .filter((s) => /^[\w.@+-]+$/.test(s))
    .map((s) => `from:${s}`);
  const q = `newer_than:${opts.days}d ${extra.length ? `(${DEFAULT_QUERY} OR ${extra.join(" OR ")})` : DEFAULT_QUERY} -in:spam -in:trash`;
  const headers = { Authorization: `Bearer ${accessToken}` };

  const list = await fetch(`${API}/messages?${new URLSearchParams({ q, maxResults: String(opts.max) })}`, { headers });
  if (!list.ok) throw new Error(`Gmail list failed (${list.status})`);
  const ids = ((await list.json()) as { messages?: { id: string }[] }).messages ?? [];

  const out: RawEmail[] = [];
  // fetch in small batches to stay well inside Gmail's rate limits
  for (let i = 0; i < ids.length; i += 10) {
    const batch = await Promise.all(
      ids.slice(i, i + 10).map(async ({ id }) => {
        const r = await fetch(`${API}/messages/${id}?format=full`, { headers });
        if (!r.ok) return null;
        const m = (await r.json()) as GmailMessage;
        const h = (n: string) => m.payload?.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? "";
        return {
          id: m.id,
          threadId: m.threadId,
          from: h("from"),
          subject: h("subject"),
          date: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : new Date().toISOString(),
          snippet: m.snippet ?? "",
          text: extractText(m.payload).slice(0, 8000),
        } satisfies RawEmail;
      }),
    );
    out.push(...(batch.filter(Boolean) as RawEmail[]));
  }
  return out;
}

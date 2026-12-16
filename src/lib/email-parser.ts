/**
 * Turns booking-platform and bill emails into structured notifications.
 * Pure functions (no I/O) — used by the /api/gmail/messages route and testable on its own.
 *
 * Email formats change over time; every rule here is "best effort" and the
 * original email is always one click away ("Open in Gmail").
 */
import type { BookingChannel, DateStr } from "./types";

export interface RawEmail {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  date: string; // ISO timestamp
  snippet: string;
  text: string;
}

export type EmailKind =
  | "booking-new"
  | "booking-request"
  | "booking-changed"
  | "booking-cancelled"
  | "guest-message"
  | "payout"
  | "review"
  | "bill"
  | "other";

export interface EmailNotification {
  id: string;
  source: "gmail";
  kind: EmailKind;
  channel?: BookingChannel;
  title: string;
  body: string;
  date: string; // ISO timestamp of the email
  sender: string;
  guestName?: string;
  checkIn?: DateStr;
  checkOut?: DateStr;
  guests?: number;
  amount?: number;
  currency?: string;
  confirmation?: string;
  provider?: string;
  /** first part of the email body, for preview and property matching */
  excerpt: string;
  link: string;
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const pad = (n: number) => String(n).padStart(2, "0");
function iso(y: number, m: number, d: number): DateStr | undefined {
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return undefined;
  return `${y}-${pad(m)}-${pad(d)}`;
}
const monthNum = (s: string) => MONTHS[s.toLowerCase().slice(0, 3)] ?? MONTHS[s.toLowerCase().slice(0, 4)];

/** Year for a date given without one: the occurrence closest after (or just before) the email date. */
function inferYear(m: number, d: number, ref: Date): number {
  const y = ref.getUTCFullYear();
  const candidate = Date.UTC(y, m - 1, d);
  return candidate < ref.getTime() - 60 * 86_400_000 ? y + 1 : y;
}

/** Parses the first date found in `s`. Supports "Nov 14, 2026", "14 Nov 2026", "2026-11-14", "14/11/2026", "Nov 14". */
export function findDate(s: string, ref: Date): DateStr | undefined {
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "i"))))
    return iso(+m[3], monthNum(m[1]), +m[2]);
  if ((m = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON}\\.?,?\\s+(\\d{4})`, "i"))))
    return iso(+m[3], monthNum(m[2]), +m[1]);
  if ((m = s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/))) return iso(+m[3], +m[2], +m[1]); // DD/MM/YYYY
  if ((m = s.match(new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})\\b`, "i")))) {
    const mo = monthNum(m[1]);
    return iso(inferYear(mo, +m[2], ref), mo, +m[2]);
  }
  if ((m = s.match(new RegExp(`\\b(\\d{1,2})\\s+${MON}\\b`, "i")))) {
    const mo = monthNum(m[2]);
    return iso(inferYear(mo, +m[1], ref), mo, +m[1]);
  }
  return undefined;
}

/** "Nov 14 – 17, 2026", "Nov 14 - Nov 17", "14–17 Nov 2026" */
function findRange(s: string, ref: Date): [DateStr, DateStr] | undefined {
  let m: RegExpMatchArray | null;
  const dash = "\\s*(?:–|—|-|to|until)\\s*";
  if ((m = s.match(new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})${dash}(?:${MON}\\.?\\s+)?(\\d{1,2}),?\\s*(\\d{4})?`, "i")))) {
    const m1 = monthNum(m[1]);
    const m2 = m[3] ? monthNum(m[3]) : m1;
    const y1 = m[5] ? +m[5] - (m2 < m1 ? 1 : 0) : inferYear(m1, +m[2], ref);
    const y2 = m2 < m1 ? y1 + 1 : y1;
    const a = iso(y1, m1, +m[2]);
    const b = iso(y2, m2, +m[4]);
    if (a && b && a < b) return [a, b];
  }
  if ((m = s.match(new RegExp(`\\b(\\d{1,2})${dash}(\\d{1,2})\\s+${MON}\\.?,?\\s*(\\d{4})?`, "i")))) {
    const mo = monthNum(m[3]);
    const y = m[4] ? +m[4] : inferYear(mo, +m[1], ref);
    const a = iso(y, mo, +m[1]);
    const b = iso(y, mo, +m[2]);
    if (a && b && a < b) return [a, b];
  }
  return undefined;
}

function labelled(text: string, label: RegExp, ref: Date): DateStr | undefined {
  const re = new RegExp(`(?:${label.source})([^\\n]{0,80})`, "i");
  const m = text.match(re);
  if (m) {
    const hit = findDate(m[m.length - 1], ref);
    if (hit) return hit;
  }
  // label on one line, value on the next
  const re2 = new RegExp(`(?:${label.source})[^\\n]*\\n\\s*([^\\n]{0,60})`, "i");
  const m2 = text.match(re2);
  return m2 ? findDate(m2[m2.length - 1], ref) : undefined;
}

/* ------------------------------------------------------------------ */
/* Money, names, misc                                                  */
/* ------------------------------------------------------------------ */
const CUR: Record<string, string> = {
  tzs: "TZS", tsh: "TZS", "tsh.": "TZS", usd: "USD", "us$": "USD", $: "USD", eur: "EUR", "€": "EUR", kes: "KES", ksh: "KES", gbp: "GBP", "£": "GBP",
};
const CUR_RE = "(TZS|TSh\\.?|Tsh\\.?|USD|US\\$|\\$|EUR|€|KES|KSh|GBP|£)";

function parseAmount(s: string): { amount: number; currency: string } | undefined {
  let m = s.match(new RegExp(`${CUR_RE}\\s?([\\d][\\d,]*(?:\\.\\d{1,2})?)`, "i"));
  if (m) return { amount: Number(m[2].replace(/,/g, "")), currency: CUR[m[1].toLowerCase()] ?? m[1].toUpperCase() };
  m = s.match(new RegExp(`([\\d][\\d,]*(?:\\.\\d{1,2})?)\\s?${CUR_RE}`, "i"));
  if (m) return { amount: Number(m[1].replace(/,/g, "")), currency: CUR[m[2].toLowerCase()] ?? m[2].toUpperCase() };
  return undefined;
}

function findAmount(text: string, labels: RegExp): { amount: number; currency: string } | undefined {
  for (const line of text.split("\n")) {
    if (labels.test(line)) {
      const a = parseAmount(line);
      if (a && a.amount > 0) return a;
    }
  }
  // label on its own line, value on the next
  const lines = text.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (labels.test(lines[i])) {
      const a = parseAmount(lines[i + 1]);
      if (a && a.amount > 0) return a;
    }
  }
  return undefined;
}

const NAME = "([A-Z][\\p{L}'’.-]+(?:[ \\t]+[A-Z][\\p{L}'’.-]+){0,3})";

function findGuest(subject: string, text: string): string | undefined {
  const pats: RegExp[] = [
    new RegExp(`(?:confirmed|cancel(?:l)?ed|altered|updated)\\s*[-–:]\\s*${NAME}\\s+(?:arrives|is|has|for|\\()`, "u"),
    new RegExp(`(?:from|with)\\s+${NAME}\\s+(?:arrives|for|on|at|\\()`, "u"),
    new RegExp(`(?:message|inquiry|enquiry|request)\\s+from\\s+${NAME}`, "iu"),
    new RegExp(`${NAME}\\s+(?:sent you a message|has sent|wrote|booked|cancel(?:l)?ed|requested)`, "u"),
    new RegExp(`(?:guest(?:'s)?\\s*name|booker(?:'s)?\\s*name|booked by|lead guest|travell?er|guest)\\s*[:\\-]\\s*${NAME}`, "iu"),
  ];
  for (const src of [subject, text]) {
    for (const re of pats) {
      const m = src.match(re);
      if (m && !/^(Airbnb|Booking|Vrbo|Your|The|New|Reservation|Guest|Check)\b/.test(m[1])) return m[1].trim();
    }
  }
  return undefined;
}

function channelFromSender(from: string): BookingChannel | undefined {
  const f = from.toLowerCase();
  if (f.includes("airbnb.")) return "Airbnb";
  if (f.includes("booking.com")) return "Booking.com";
  if (f.includes("vrbo.") || f.includes("homeaway.") || f.includes("expedia.")) return "VRBO";
  return undefined;
}

function senderName(from: string) {
  const m = from.match(/^\s*"?([^"<]+?)"?\s*</);
  return (m ? m[1] : from.replace(/<.*>/, "")).trim() || from;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
export function classify(subject: string, snippet: string, from: string, isBillSender = false): EmailKind {
  const s = `${subject} ${snippet}`.toLowerCase();
  const platform = channelFromSender(from);
  if (platform) {
    if (/cancel/.test(s)) return "booking-cancelled";
    if (/(alter|modif|change[sd]?|updated?)\b.*(reservation|booking|stay|dates)|(reservation|booking)\s+(alter|modif|change|update)/.test(s)) return "booking-changed";
    if (/request to book|booking request|inquiry|enquiry|pre-?approv|wants to book|pending/.test(s)) return "booking-request";
    if (/confirmed|new booking|new reservation|instant book|reservation from|you have a new|is booked|booking confirmation|has booked|booked/.test(s)) return "booking-new";
    if (/payout|payment (?:sent|of|is on)|transferred|has been paid|remittance|invoice from booking/.test(s)) return "payout";
    if (/review/.test(s)) return "review";
    if (/message|sent you|wrote|^re:|reply|question/.test(s)) return "guest-message";
    return "other";
  }
  if (isBillSender || /\b(bill|invoice|statement|payment due|amount due|due date|luku|token purchase|receipt|subscription renew)/.test(s))
    return "bill";
  return "other";
}

const TITLES: Record<EmailKind, string> = {
  "booking-new": "New booking",
  "booking-request": "Booking request",
  "booking-changed": "Booking changed",
  "booking-cancelled": "Booking cancelled",
  "guest-message": "Guest message",
  payout: "Payout",
  review: "New review",
  bill: "Bill received",
  other: "Email",
};

export function parseEmail(e: RawEmail, billSenders: string[] = []): EmailNotification {
  const ref = new Date(e.date);
  const fromL = e.from.toLowerCase();
  const isBillSender = billSenders.some((b) => b && fromL.includes(b.toLowerCase()));
  const kind = classify(e.subject, e.snippet, e.from, isBillSender);
  const channel = channelFromSender(e.from);
  const text = `${e.subject}\n${e.text || e.snippet}`;

  const n: EmailNotification = {
    id: `gmail-${e.id}`,
    source: "gmail",
    kind,
    channel,
    title: TITLES[kind],
    body: e.subject || e.snippet,
    date: e.date,
    sender: senderName(e.from),
    excerpt: (e.text || e.snippet).replace(/\s+\n/g, "\n").slice(0, 700),
    link: `https://mail.google.com/mail/u/0/#all/${e.threadId || e.id}`,
  };

  if (kind.startsWith("booking") || kind === "guest-message" || kind === "review") {
    n.guestName = findGuest(e.subject, e.text || e.snippet);
    const ci = labelled(text, /check[-\s]?in|arriv(?:al|es|ing)/, ref);
    const co = labelled(text, /check[-\s]?out|depart(?:ure|s|ing)/, ref);
    const range = findRange(text, ref);
    n.checkIn = ci ?? range?.[0];
    n.checkOut = co ?? range?.[1];
    if (n.checkIn && n.checkOut && n.checkOut <= n.checkIn) n.checkOut = undefined;
    const g = text.match(/(\d{1,2})\s+(?:adults?|guests?|people|persons?)/i);
    if (g) n.guests = Number(g[1]);
    const c = text.match(/(?:confirmation|reservation|booking)\s*(?:code|number|no\.?|#|id)\s*[:#]?\s*([A-Z0-9]{6,14})\b/i);
    if (c) n.confirmation = c[1];
    const amt = findAmount(text, /(total|you(?:'ll)? earn|payout|price|amount)/i);
    if (amt) Object.assign(n, amt);
  } else if (kind === "payout") {
    const amt = findAmount(text, /(payout|amount|total|sent|paid)/i) ?? parseAmount(text);
    if (amt) Object.assign(n, amt);
  } else if (kind === "bill") {
    n.provider = n.sender;
    const amt = findAmount(text, /(amount due|total due|balance due|total|amount|kiasi|deni)/i) ?? parseAmount(text);
    if (amt) Object.assign(n, amt);
    const due = labelled(text, /due\s*(?:date|by|on)?|pay\s*by/, ref);
    if (due) n.checkIn = due; // reused as "due date" for bills
  }

  // Readable one-line summary
  const parts: string[] = [];
  if (n.guestName) parts.push(n.guestName);
  const short = (d: DateStr) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  if (n.checkIn && kind !== "bill") parts.push(n.checkOut ? `${short(n.checkIn)} → ${short(n.checkOut)}` : `arrives ${short(n.checkIn)}`);
  if (n.channel) parts.push(n.channel);
  if (parts.length && kind !== "bill") n.title = `${TITLES[kind]} · ${parts.join(" · ")}`;
  if (kind === "bill") n.title = `${TITLES[kind]} · ${n.sender}`;
  return n;
}

import type { DateStr } from "./types";

const DAY = 86_400_000;

/** Parse YYYY-MM-DD as a UTC midnight timestamp (timezone-safe). */
export function parse(d: DateStr): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function fmt(ts: number): DateStr {
  return new Date(ts).toISOString().slice(0, 10);
}

export function today(): DateStr {
  const now = new Date();
  return fmt(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function addDays(d: DateStr, n: number): DateStr {
  return fmt(parse(d) + n * DAY);
}

export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((parse(b) - parse(a)) / DAY);
}

export function addMonths(d: DateStr, n: number): DateStr {
  const dt = new Date(parse(d));
  return fmt(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + n, 1));
}

export function startOfMonth(d: DateStr): DateStr {
  return d.slice(0, 8) + "01";
}

export function endOfMonth(d: DateStr): DateStr {
  // exclusive end = first day of next month
  return addMonths(d, 1);
}

export function daysInMonth(d: DateStr): number {
  return diffDays(startOfMonth(d), endOfMonth(d));
}

export function monthKey(d: DateStr): string {
  return d.slice(0, 7);
}

export function monthLabel(d: DateStr, style: "short" | "long" = "short"): string {
  return new Date(parse(d)).toLocaleDateString("en-US", {
    month: style,
    year: style === "long" ? "numeric" : "2-digit",
    timeZone: "UTC",
  });
}

export function prettyDate(d: DateStr, withWeekday = false): string {
  return new Date(parse(d)).toLocaleDateString("en-GB", {
    weekday: withWeekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shortDate(d: DateStr): string {
  return new Date(parse(d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function weekday(d: DateStr): number {
  return new Date(parse(d)).getUTCDay();
}

/** Number of nights of [aStart, aEnd) that fall inside [bStart, bEnd). */
export function overlapNights(
  aStart: DateStr,
  aEnd: DateStr,
  bStart: DateStr,
  bEnd: DateStr,
): number {
  const s = Math.max(parse(aStart), parse(bStart));
  const e = Math.min(parse(aEnd), parse(bEnd));
  return Math.max(0, Math.round((e - s) / DAY));
}

export function rangesOverlap(
  aStart: DateStr,
  aEnd: DateStr,
  bStart: DateStr,
  bEnd: DateStr,
): boolean {
  return parse(aStart) < parse(bEnd) && parse(bStart) < parse(aEnd);
}

export function eachDay(start: DateStr, endExclusive: DateStr): DateStr[] {
  const out: DateStr[] = [];
  for (let t = parse(start); t < parse(endExclusive); t += DAY) out.push(fmt(t));
  return out;
}

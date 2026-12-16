import { parse } from "@/lib/dates";
import type { DateStr } from "@/lib/types";

export function formatMoney(n: number, currency: string, locale: string) {
  try {
    return new Intl.NumberFormat(locale || "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${currency} ${Math.round(n).toLocaleString()}`;
  }
}

export function niceDate(d: DateStr, withWeekday = true) {
  return new Date(parse(d)).toLocaleDateString("en-GB", {
    weekday: withWeekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function nightsLabel(n: number) {
  return `${n} night${n === 1 ? "" : "s"}`;
}

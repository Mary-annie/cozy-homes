/**
 * Pricing and availability rules shared by the website (live price in the
 * booking panel) and the server (the price actually charged). The server
 * always recalculates — the browser's numbers are only a preview.
 */
import { addDays, diffDays, parse } from "./dates";
import type { Booking, DateStr, Property } from "./types";

export const MAX_NIGHTS = 60;
export const PRICE_ON_REQUEST = "Prices for this home aren't online yet. Contact us for a quote.";
export const MAX_DAYS_AHEAD = 540;

/** Does this booking occupy the calendar right now? */
export function isBlocking(b: Booking, nowIso: string): boolean {
  if (b.status === "cancelled") return false;
  if (b.payment && b.payment.status !== "paid" && b.holdExpiresAt && b.holdExpiresAt < nowIso) return false;
  return true;
}

/** Booked ranges for a property, without any guest details (safe to send to the public). */
export function blockedRanges(bookings: Booking[], propertyId: string, from: DateStr, nowIso: string) {
  return bookings
    .filter((b) => b.propertyId === propertyId && isBlocking(b, nowIso) && parse(b.checkOut) > parse(from))
    .map((b) => ({ checkIn: b.checkIn, checkOut: b.checkOut }))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
}

export interface Quote {
  ok: boolean;
  error?: string;
  nights: number;
  nightlyRate: number;
  cleaningFee: number;
  total: number;
}

export function quoteStay(
  p: Property,
  checkIn: DateStr,
  checkOut: DateStr,
  guests: number,
  ranges: { checkIn: DateStr; checkOut: DateStr }[],
  today: DateStr,
): Quote {
  const base = { nights: 0, nightlyRate: p.nightlyRate, cleaningFee: p.cleaningFee, total: 0 };
  if (!(p.nightlyRate > 0)) return { ...base, ok: false, error: PRICE_ON_REQUEST };
  const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(parse(d));
  if (!valid(checkIn) || !valid(checkOut)) return { ...base, ok: false, error: "Choose your check-in and check-out dates." };
  const nights = diffDays(checkIn, checkOut);
  const q = { ...base, nights, total: nights * p.nightlyRate + p.cleaningFee };
  if (parse(checkIn) < parse(today)) return { ...q, ok: false, error: "Check-in can't be in the past." };
  if (diffDays(today, checkIn) > MAX_DAYS_AHEAD) return { ...q, ok: false, error: "We take bookings up to 18 months ahead." };
  if (nights < 1) return { ...q, ok: false, error: "Check-out must be after check-in." };
  if (nights < p.minNights) return { ...q, ok: false, error: `This home has a ${p.minNights}-night minimum stay.` };
  if (nights > MAX_NIGHTS) return { ...q, ok: false, error: `For stays longer than ${MAX_NIGHTS} nights, please contact us.` };
  if (!Number.isInteger(guests) || guests < 1) return { ...q, ok: false, error: "Add at least one guest." };
  if (guests > p.maxGuests) return { ...q, ok: false, error: `This home sleeps up to ${p.maxGuests} guests.` };
  const clash = ranges.find((r) => parse(r.checkIn) < parse(checkOut) && parse(checkIn) < parse(r.checkOut));
  if (clash) return { ...q, ok: false, error: "Some of those nights are already booked. Try different dates." };
  return { ...q, ok: true };
}

/** Every night (YYYY-MM-DD) that is taken, for drawing the calendar. */
export function takenNights(ranges: { checkIn: DateStr; checkOut: DateStr }[]): Set<DateStr> {
  const out = new Set<DateStr>();
  for (const r of ranges) {
    for (let d = r.checkIn; parse(d) < parse(r.checkOut); d = addDays(d, 1)) out.add(d);
  }
  return out;
}

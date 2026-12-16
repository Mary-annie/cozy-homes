import {
  addDays,
  addMonths,
  diffDays,
  monthKey,
  overlapNights,
  parse,
  startOfMonth,
  today,
} from "./dates";
import type {
  Booking,
  DateStr,
  Expense,
  InventoryItem,
  Property,
} from "./types";

export const isActiveBooking = (b: Booking) => b.status !== "cancelled";

export function nights(b: Pick<Booking, "checkIn" | "checkOut">): number {
  return Math.max(0, diffDays(b.checkIn, b.checkOut));
}

export function bookingGross(b: Booking): number {
  return nights(b) * b.nightlyRate + b.cleaningFee;
}

export function bookingNet(b: Booking): number {
  return bookingGross(b) - b.platformFee;
}

export function bookingBalance(b: Booking): number {
  return Math.max(0, bookingGross(b) - b.amountPaid);
}

/** Net revenue of a booking that falls in [start, end) – apportioned per night. */
export function revenueInRange(b: Booking, start: DateStr, end: DateStr): number {
  const n = nights(b);
  if (!n || !isActiveBooking(b)) return 0;
  const inRange = overlapNights(b.checkIn, b.checkOut, start, end);
  return (bookingNet(b) / n) * inRange;
}

export function grossInRange(b: Booking, start: DateStr, end: DateStr): number {
  const n = nights(b);
  if (!n || !isActiveBooking(b)) return 0;
  return (bookingGross(b) / n) * overlapNights(b.checkIn, b.checkOut, start, end);
}

export type ExpenseStatus = "paid" | "overdue" | "due-soon" | "upcoming";

export function expenseStatus(e: Expense, ref: DateStr = today()): ExpenseStatus {
  if (e.paidDate) return "paid";
  const d = diffDays(ref, e.dueDate);
  if (d < 0) return "overdue";
  if (d <= 7) return "due-soon";
  return "upcoming";
}

export function expensesInRange(
  expenses: Expense[],
  start: DateStr,
  end: DateStr,
): Expense[] {
  const s = parse(start);
  const e = parse(end);
  return expenses.filter((x) => {
    const t = parse(x.dueDate);
    return t >= s && t < e;
  });
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export interface PeriodStats {
  revenue: number; // net of platform fees
  gross: number;
  platformFees: number;
  expenses: number;
  profit: number;
  bookedNights: number;
  availableNights: number;
  occupancy: number; // 0..1
  adr: number; // average daily rate (gross / booked nights)
  revpar: number; // revenue per available night
  bookingsCount: number;
}

export function periodStats(
  properties: Property[],
  bookings: Booking[],
  expenses: Expense[],
  start: DateStr,
  end: DateStr,
): PeriodStats {
  const ids = new Set(properties.map((p) => p.id));
  const bs = bookings.filter((b) => ids.has(b.propertyId) && isActiveBooking(b));
  const es = expensesInRange(
    expenses.filter((e) => ids.has(e.propertyId)),
    start,
    end,
  );

  const revenue = sum(bs.map((b) => revenueInRange(b, start, end)));
  const gross = sum(bs.map((b) => grossInRange(b, start, end)));
  const bookedNights = sum(
    bs.map((b) => overlapNights(b.checkIn, b.checkOut, start, end)),
  );
  const availableNights =
    properties.filter((p) => p.status === "active").length * diffDays(start, end);
  const exp = sum(es.map((e) => e.amount));
  const bookingsCount = bs.filter((b) => overlapNights(b.checkIn, b.checkOut, start, end) > 0).length;

  return {
    revenue,
    gross,
    platformFees: gross - revenue,
    expenses: exp,
    profit: revenue - exp,
    bookedNights,
    availableNights,
    occupancy: availableNights ? Math.min(1, bookedNights / availableNights) : 0,
    adr: bookedNights ? gross / bookedNights : 0,
    revpar: availableNights ? revenue / availableNights : 0,
    bookingsCount,
  };
}

export interface MonthPoint {
  key: string;
  start: DateStr;
  revenue: number;
  expenses: number;
  profit: number;
  occupancy: number;
}

export function monthlySeries(
  properties: Property[],
  bookings: Booking[],
  expenses: Expense[],
  months: number,
  endMonth: DateStr = today(),
): MonthPoint[] {
  const last = startOfMonth(endMonth);
  const out: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const start = addMonths(last, -i);
    const end = addMonths(start, 1);
    const s = periodStats(properties, bookings, expenses, start, end);
    out.push({
      key: monthKey(start),
      start,
      revenue: s.revenue,
      expenses: s.expenses,
      profit: s.profit,
      occupancy: s.occupancy,
    });
  }
  return out;
}

/** Suggested purchase quantity: top up to 2× minimum, or replace worn items one-for-one. */
export function restockQty(i: InventoryItem): number {
  if (i.condition === "replace") return Math.max(1, i.minQuantity - i.quantity, Math.min(i.quantity, i.minQuantity));
  return Math.max(0, i.minQuantity * 2 - i.quantity);
}

export function lowStock(items: InventoryItem[]): InventoryItem[] {
  return items.filter((i) => i.quantity < i.minQuantity || i.condition === "replace");
}

export function bookingsOnDay(bookings: Booking[], d: DateStr) {
  const active = bookings.filter(isActiveBooking);
  return {
    arrivals: active.filter((b) => b.checkIn === d),
    departures: active.filter((b) => b.checkOut === d),
    inHouse: active.filter((b) => parse(b.checkIn) <= parse(d) && parse(b.checkOut) > parse(d)),
  };
}

export function upcomingMovements(bookings: Booking[], from: DateStr, days: number) {
  const end = addDays(from, days);
  const events: { date: DateStr; type: "in" | "out"; booking: Booking }[] = [];
  for (const b of bookings.filter(isActiveBooking)) {
    if (parse(b.checkIn) >= parse(from) && parse(b.checkIn) < parse(end))
      events.push({ date: b.checkIn, type: "in", booking: b });
    if (parse(b.checkOut) >= parse(from) && parse(b.checkOut) < parse(end))
      events.push({ date: b.checkOut, type: "out", booking: b });
  }
  return events.sort(
    (a, b) =>
      parse(a.date) - parse(b.date) ||
      (a.type === "out" ? -1 : 1) - (b.type === "out" ? -1 : 1),
  );
}

export function findConflict(
  bookings: Booking[],
  candidate: Pick<Booking, "id" | "propertyId" | "checkIn" | "checkOut">,
): Booking | undefined {
  return bookings.find(
    (b) =>
      b.id !== candidate.id &&
      b.propertyId === candidate.propertyId &&
      isActiveBooking(b) &&
      parse(b.checkIn) < parse(candidate.checkOut) &&
      parse(candidate.checkIn) < parse(b.checkOut),
  );
}

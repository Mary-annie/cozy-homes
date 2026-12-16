import "server-only";
import { randomBytes } from "node:crypto";
import { prettyDate, today } from "../dates";
import { blockedRanges, isBlocking, quoteStay } from "../pricing";
import type { Booking, Property, SiteEvent, SiteEventType, WebsiteSettings } from "../types";
import { safeEqual } from "./auth";
import { emailEnabled, sendEmail } from "./mailer";
import { checkPayment, createCheckout, manualPaymentsReady, paymentConfig, type PaymentMethod, type StatusResult } from "./payments";
import { mutate, readStore } from "./store";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
function makeReference(existing: Set<string>) {
  for (;;) {
    const bytes = randomBytes(6);
    const code = Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");
    const ref = `CH-${code}`;
    if (!existing.has(ref)) return ref;
  }
}

function event(type: SiteEventType, title: string, body: string, b?: Booking): SiteEvent {
  return {
    id: `ev-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`,
    type,
    createdAt: new Date().toISOString(),
    title,
    body,
    bookingId: b?.id,
    propertyId: b?.propertyId,
  };
}

function money(n: number, currency: string, locale: string) {
  try {
    return new Intl.NumberFormat(locale || "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${currency} ${Math.round(n).toLocaleString()}`;
  }
}

export function bookingTotal(b: Booking) {
  const nights = Math.max(0, Math.round((Date.parse(b.checkOut) - Date.parse(b.checkIn)) / 86_400_000));
  return nights * b.nightlyRate + b.cleaningFee;
}

/* ------------------------------------------------------------------ */
/* Abuse protection: limit how many holds one visitor can create       */
/* ------------------------------------------------------------------ */
const holdsByIp = new Map<string, number[]>();
export function allowBookingAttempt(ip: string): boolean {
  const now = Date.now();
  if (holdsByIp.size > 5_000) holdsByIp.clear(); // keep memory bounded under a flood
  const recent = (holdsByIp.get(ip) ?? []).filter((t) => now - t < 30 * 60_000);
  if (recent.length >= 6) return false;
  recent.push(now);
  holdsByIp.set(ip, recent);
  return true;
}

/* ------------------------------------------------------------------ */
/* The guest's own hold                                                */
/*                                                                     */
/* When a guest clicks "Pay by card" their browser gets a cookie with  */
/* the hold's reference and secret. If they come back before paying    */
/* (browser Back, Cancel on Pesapal, "Change dates"), their own hold   */
/* doesn't block them, and paying again replaces it instead of failing */
/* with "already booked". Everyone else still sees the dates as held.  */
/* ------------------------------------------------------------------ */
export const HOLD_COOKIE = "ch_hold";
export const HOLD_COOKIE_MAX_AGE = 2 * 86_400;

export interface HoldRef {
  ref: string;
  t: string;
}

export function holdCookieValue(ref: string, t: string) {
  return `${ref}.${t}`;
}

export function holdCookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: HOLD_COOKIE_MAX_AGE };
}

export function parseHoldCookie(value: string | undefined): HoldRef | null {
  if (!value) return null;
  const i = value.indexOf(".");
  if (i < 1) return null;
  return { ref: value.slice(0, i), t: value.slice(i + 1) };
}

function findOwn(bookings: Booking[], hold: HoldRef | null | undefined) {
  if (!hold) return undefined;
  return bookings.find((b) => b.source === "website" && b.reference === hold.ref && safeEqual(b.guestToken, hold.t));
}

/** An unpaid website hold that the guest could still replace. */
function isOpenHold(b: Booking) {
  return b.status === "pending" && !!b.payment && b.payment.status !== "paid" && b.payment.status !== "refunded";
}

/** All bookings except the guest's own unpaid hold (so it doesn't block them). */
function withoutOwnHold(bookings: Booking[], hold: HoldRef | null | undefined) {
  const own = findOwn(bookings, hold);
  return own && isOpenHold(own) ? bookings.filter((b) => b.id !== own.id) : bookings;
}

/* ------------------------------------------------------------------ */
/* Public reads                                                        */
/* ------------------------------------------------------------------ */
export async function listedProperties() {
  const { data } = await readStore();
  return {
    settings: data.settings,
    properties: data.properties.filter((p) => p.listed && p.status === "active"),
  };
}

export async function propertyBySlug(slug: string, hold?: HoldRef | null) {
  const { data } = await readStore();
  const p = data.properties.find((x) => x.slug === slug && x.listed && x.status === "active");
  if (!p) return null;
  const now = new Date().toISOString();
  const own = findOwn(data.bookings, hold);
  return {
    property: p,
    settings: data.settings,
    ranges: blockedRanges(withoutOwnHold(data.bookings, hold), p.id, today(), now),
    /** the guest's latest website booking for this home, if their browser has one */
    ownBooking: own?.propertyId === p.id ? own : undefined,
  };
}

/** Which listed homes are free for the given dates (for the home-page search). */
export async function availabilityFor(checkIn: string, checkOut: string, guests: number, hold?: HoldRef | null) {
  const { data } = await readStore();
  const now = new Date().toISOString();
  const t = today();
  const bookings = withoutOwnHold(data.bookings, hold);
  const result: Record<string, { ok: boolean; error?: string; total: number; nights: number }> = {};
  for (const p of data.properties.filter((x) => x.listed && x.status === "active")) {
    const q = quoteStay(p, checkIn, checkOut, guests, blockedRanges(bookings, p.id, t, now), t);
    result[p.id] = { ok: q.ok, error: q.error, total: q.total, nights: q.nights };
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Create a booking from the website and start payment                 */
/* ------------------------------------------------------------------ */
export interface GuestInput {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  name: string;
  email: string;
  phone: string;
  country: string;
  notes: string;
  /** card (Pesapal) or manual (Lipa Namba / bank transfer, confirmed by the owner) */
  method: PaymentMethod;
}

const clean = (s: unknown, max: number) =>
  String(s ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

export function validateGuest(raw: Record<string, unknown>): { input?: GuestInput; error?: string } {
  const input: GuestInput = {
    propertyId: clean(raw.propertyId, 80),
    checkIn: clean(raw.checkIn, 10),
    checkOut: clean(raw.checkOut, 10),
    guests: Number(raw.guests),
    name: clean(raw.name, 80),
    email: clean(raw.email, 120).toLowerCase(),
    phone: clean(raw.phone, 30),
    country: clean(raw.country, 2).toUpperCase(),
    notes: clean(raw.notes, 600),
    method: raw.method === "manual" ? "manual" : "card",
  };
  if (input.name.length < 2) return { error: "Enter the lead guest's full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.email)) return { error: "Enter a valid email address — your confirmation goes there." };
  if (!/^\+?[\d\s()-]{7,20}$/.test(input.phone)) return { error: "Enter a phone number we can reach you on, with country code." };
  if (raw.acceptTerms !== true) return { error: "Please accept the house rules and cancellation policy." };
  return { input };
}

const MANUAL_METHOD = "Lipa Namba / bank transfer";

export function confirmationUrl(baseUrl: string, b: Pick<Booking, "reference" | "guestToken">) {
  return `${baseUrl}/book/confirmation?ref=${encodeURIComponent(b.reference!)}&t=${encodeURIComponent(b.guestToken!)}`;
}

export async function createWebsiteBooking(input: GuestInput, baseUrl: string, previous?: HoldRef | null) {
  const cfg = paymentConfig();
  const manual = input.method === "manual";

  // 1. Re-check everything server-side and place a hold on the dates.
  const created = await mutate((d) => {
    if (!d.settings.website.enabled) return { error: "Online booking is paused. Please contact us directly." };
    if (manual && !manualPaymentsReady(d.settings.website)) return { error: "Paying by Lipa Namba or bank transfer isn't available right now." };
    if (!manual && !cfg.provider) return { error: "Card payment isn't available right now." };
    const w = d.settings.website;
    const p = d.properties.find((x) => x.id === input.propertyId && x.listed && x.status === "active");
    if (!p) return { error: "This home isn't available for booking." };
    const now = new Date();
    // the guest's own unpaid hold on this home (they went back before paying) gets replaced
    const own = findOwn(d.bookings, previous);
    const replacing = own && own.propertyId === p.id && isOpenHold(own) ? own : undefined;
    const others = replacing ? d.bookings.filter((x) => x.id !== replacing.id) : d.bookings;
    const q = quoteStay(p, input.checkIn, input.checkOut, input.guests, blockedRanges(others, p.id, today(), now.toISOString()), today());
    if (!q.ok) return { error: q.error };

    const b: Booking = {
      id: `b-web-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`,
      propertyId: p.id,
      guestName: input.name,
      guestEmail: input.email,
      guestPhone: input.phone,
      guestCountry: input.country || undefined,
      guests: input.guests,
      channel: "Website",
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      checkInTime: d.settings.defaultCheckInTime,
      checkOutTime: d.settings.defaultCheckOutTime,
      nightlyRate: p.nightlyRate,
      cleaningFee: p.cleaningFee,
      // no card fee on Lipa Namba / bank payments
      platformFee: manual ? 0 : Math.round((q.total * w.paymentFeePercent) / 100),
      amountPaid: 0,
      status: "pending",
      notes: input.notes ? `Guest note: ${input.notes}` : undefined,
      source: "website",
      reference: makeReference(new Set(d.bookings.map((x) => x.reference).filter(Boolean) as string[])),
      guestToken: randomBytes(18).toString("base64url"),
      createdAt: now.toISOString(),
      holdExpiresAt: new Date(now.getTime() + (manual ? w.manualPayments.holdHours * 3_600_000 : w.holdMinutes * 60_000)).toISOString(),
      payment: manual
        ? { provider: "manual", status: "pending", amount: q.total, currency: d.settings.currency, method: MANUAL_METHOD }
        : { provider: cfg.provider!, status: "pending", amount: q.total, currency: d.settings.currency },
    };
    if (replacing) {
      // Released, not deleted: if a payment for it still lands, the usual late-payment
      // check confirms it (dates free) or flags a clash for the owner.
      replacing.status = "cancelled";
      replacing.payment = { ...replacing.payment!, status: "expired", message: `Replaced by ${b.reference}` };
      replacing.notes = `${replacing.notes ? replacing.notes + "\n" : ""}Guest went back before paying and started again as ${b.reference}.`;
    }
    d.bookings.push(b);
    d.events.push(
      manual
        ? event(
            "website-booking-requested",
            `Waiting for payment · ${b.guestName}`,
            `${p.name}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}, ${b.guests} guest${b.guests > 1 ? "s" : ""}. They'll pay ${money(q.total, d.settings.currency, d.settings.locale)} by Lipa Namba or bank transfer. Dates held for ${w.manualPayments.holdHours} hours.`,
            b,
          )
        : event(
            "website-booking-started",
            `Checkout started · ${b.guestName}`,
            `${p.name}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}. Waiting for card payment.`,
            b,
          ),
    );
    return { booking: b, property: p, currency: d.settings.currency };
  });
  if ("error" in created) return { error: created.error };

  const { booking, property, currency } = created;

  // 2a. Lipa Namba / bank: no provider to talk to. Show the guest how to pay.
  if (manual) {
    await sendManualInstructions(booking, property, baseUrl);
    return { redirectUrl: confirmationUrl(baseUrl, booking), reference: booking.reference!, token: booking.guestToken! };
  }

  // 2b. Card: create the payment with the provider.
  try {
    const checkout = await createCheckout(cfg.provider!, booking, property, booking.payment!.amount, currency, baseUrl);
    await mutate((d) => {
      const b = d.bookings.find((x) => x.id === booking.id);
      if (b?.payment) b.payment.trackingId = checkout.trackingId;
    });
    return { redirectUrl: checkout.redirectUrl, reference: booking.reference!, token: booking.guestToken! };
  } catch (e) {
    console.error("[booking] payment start failed:", (e as Error).message);
    await mutate((d) => {
      const b = d.bookings.find((x) => x.id === booking.id);
      if (b) {
        b.status = "cancelled";
        if (b.payment) b.payment = { ...b.payment, status: "failed", message: "Could not start payment" };
      }
    });
    return { error: "We couldn't start the card payment. No money was taken — please try again in a minute." };
  }
}

/* ------------------------------------------------------------------ */
/* Payment results                                                     */
/* ------------------------------------------------------------------ */
export async function findGuestBooking(reference: string, token: string) {
  const { data } = await readStore();
  const b = data.bookings.find((x) => x.reference === reference && x.source === "website");
  if (!b || !safeEqual(b.guestToken, token)) return null;
  const p = data.properties.find((x) => x.id === b.propertyId);
  return { booking: b, property: p, settings: data.settings };
}

/** Asks the provider for the latest status and records it. Safe to call many times. */
export async function refreshPayment(match: (b: Booking) => boolean) {
  const { data } = await readStore();
  const b = data.bookings.find(match);
  if (!b?.payment) return null;
  if (b.payment.status === "paid" || b.payment.status === "refunded") return b;
  let result: StatusResult;
  try {
    result = await checkPayment(b.payment.provider, b);
  } catch (e) {
    console.error("[booking] status check failed:", (e as Error).message);
    return b;
  }
  return applyPaymentResult(b.id, result);
}

export async function applyPaymentResult(bookingId: string, r: StatusResult) {
  let notify: { b: Booking; p?: Property; issue?: "clash" | "amount" } | null = null;

  const updated = await mutate((d) => {
    const b = d.bookings.find((x) => x.id === bookingId);
    if (!b?.payment) return null;
    const p = d.properties.find((x) => x.id === b.propertyId);
    const now = new Date().toISOString();
    const prev = b.payment.status;
    b.payment = {
      ...b.payment,
      lastChecked: now,
      method: r.method ?? b.payment.method,
      confirmationCode: r.confirmationCode ?? b.payment.confirmationCode,
      message: r.message ?? b.payment.message,
    };

    if (r.status === "paid" && prev !== "paid") {
      const total = bookingTotal(b);
      const currency = b.payment.currency;
      const fmt = (n: number, c = currency) => money(n, c, d.settings.locale);
      // The amount is fixed by us when the order is created, so a mismatch shouldn't
      // happen. If it ever does, don't confirm the stay until the owner has looked.
      const wrongCurrency = Boolean(r.currency) && r.currency !== b.payment.currency;
      const short = r.amount !== undefined && Math.round(r.amount) < Math.round(b.payment.amount);
      const amountIssue = wrongCurrency || short;
      b.payment.status = "paid";
      b.payment.paidAt = now;
      b.amountPaid = amountIssue ? (wrongCurrency ? 0 : r.amount!) : total;
      b.holdExpiresAt = undefined;
      // dates may have been released and re-booked if the payment arrived very late
      const conflict = d.bookings.some(
        (o) =>
          o.id !== b.id &&
          o.propertyId === b.propertyId &&
          isBlocking(o, now) &&
          o.checkIn < b.checkOut &&
          b.checkIn < o.checkOut,
      );
      const issue = amountIssue ? ("amount" as const) : conflict ? ("clash" as const) : undefined;
      b.payment.issue = issue;
      b.status = issue ? "pending" : "confirmed";
      const paidText = r.amount !== undefined ? fmt(r.amount, r.currency || b.payment.currency) : fmt(total);
      if (conflict) b.notes = `${b.notes ? b.notes + "\n" : ""}⚠ Paid after the hold expired and the dates were taken — contact the guest to move or refund.`;
      if (amountIssue) {
        b.notes = `${b.notes ? b.notes + "\n" : ""}⚠ Pesapal reports ${paidText} paid, but this stay costs ${fmt(b.payment.amount)}. Check the payment in your Pesapal dashboard before confirming.`;
      }
      d.events.push(
        event(
          "website-booking-paid",
          amountIssue
            ? `Payment amount doesn't match · ${b.guestName}`
            : conflict
              ? `Paid, but dates clash · ${b.guestName}`
              : `New website booking · ${b.guestName}`,
          `${p?.name ?? "Property"}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}, ${b.guests} guest${b.guests > 1 ? "s" : ""}. Paid ${paidText}${b.payment.method ? ` by ${b.payment.method}` : ""}.`,
          b,
        ),
      );
      notify = { b: structuredClone(b), p, issue };
    } else if (r.status === "failed" && prev === "pending") {
      b.payment.status = "failed";
      d.events.push(
        event(
          "website-payment-failed",
          `Card payment failed · ${b.guestName}`,
          `${p?.name ?? "Property"}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}. The guest can retry until the hold ends.`,
          b,
        ),
      );
    } else if (r.status === "refunded" && prev !== "refunded") {
      b.payment.status = "refunded";
      b.status = "cancelled";
    }
    return structuredClone(b);
  });

  if (notify) await sendBookingEmails(notify);
  return updated;
}

const g = globalThis as typeof globalThis & { __cozySweepChecks?: Map<string, number> };
const sweepChecks = (g.__cozySweepChecks ??= new Map<string, number>());

/** Releases dates held by unpaid website bookings whose time ran out. */
export async function expireStaleHolds() {
  const { data } = await readStore();
  const now = new Date().toISOString();
  const stale = data.bookings.filter(
    (b) => b.source === "website" && b.status === "pending" && b.payment && b.payment.status !== "paid" && b.holdExpiresAt && b.holdExpiresAt < now,
  );
  if (!stale.length) return 0;

  // Before releasing a Pesapal hold, ask Pesapal. The guest may have paid and the
  // notification got lost (server restarting, network blip): that's a booking, not a release.
  const release: Booking[] = [];
  for (const s of stale) {
    if (s.payment!.provider === "pesapal" && s.payment!.trackingId) {
      if (Date.now() - (sweepChecks.get(s.id) ?? 0) < 60_000) continue; // asked a moment ago
      sweepChecks.set(s.id, Date.now());
      try {
        const r = await checkPayment("pesapal", s);
        if (r.status === "paid") {
          await applyPaymentResult(s.id, r);
          sweepChecks.delete(s.id);
          continue;
        }
      } catch (e) {
        // Pesapal unreachable: the dates are already free for others; keep asking for a while.
        if (Date.now() - Date.parse(s.holdExpiresAt!) < 6 * 3_600_000) {
          console.error("[booking] couldn't check payment before releasing hold:", (e as Error).message);
          continue;
        }
      }
    }
    sweepChecks.delete(s.id);
    release.push(s);
  }
  if (!release.length) return 0;

  await mutate((d) => {
    for (const s of release) {
      const b = d.bookings.find((x) => x.id === s.id);
      if (!b || b.status !== "pending" || b.payment?.status === "paid") continue;
      b.status = "cancelled";
      if (b.payment) b.payment.status = "expired";
      const p = d.properties.find((x) => x.id === b.propertyId);
      d.events.push(
        event(
          "website-hold-expired",
          `Unpaid booking released · ${b.guestName}`,
          `${p?.name ?? "Property"}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}. Payment wasn't completed, so the dates are open again. ${b.guestPhone ? `Phone ${b.guestPhone}` : ""}`.trim(),
          b,
        ),
      );
    }
    // keep the event log from growing forever
    if (d.events.length > 500) d.events = d.events.slice(-500);
  });
  return release.length;
}

/* ------------------------------------------------------------------ */
/* Emails                                                              */
/* ------------------------------------------------------------------ */
async function sendBookingEmails({ b, p, issue }: { b: Booking; p?: Property; issue?: "clash" | "amount" }) {
  if (!emailEnabled()) return;
  const { data } = await readStore();
  const s = data.settings;
  const total = money(b.amountPaid || bookingTotal(b), s.currency, s.locale);
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, "");

  if (!issue && b.guestEmail) {
    await sendEmail(b.guestEmail, `Your stay at ${p?.name ?? s.businessName} is confirmed (${b.reference})`, [
      `Hi ${b.guestName.split(" ")[0]},`,
      `Thank you for booking with ${s.businessName}. Your payment was received and your stay is confirmed.`,
      "",
      ["Booking reference", b.reference!],
      ["Home", p?.name ?? ""],
      ["Address", [p?.address, p?.city].filter(Boolean).join(", ")],
      ["Check-in", `${prettyDate(b.checkIn, true)} from ${b.checkInTime}`],
      ["Check-out", `${prettyDate(b.checkOut, true)} by ${b.checkOutTime}`],
      ["Guests", String(b.guests)],
      ["Paid", total],
      "",
      ...(p?.arrivalInfo ? ["Arrival details:", p.arrivalInfo, ""] : []),
      ...(base ? [`View your booking: ${base}/book/confirmation?ref=${b.reference}&t=${b.guestToken}`] : []),
      [s.website.contactPhone && `Questions? Call or WhatsApp ${s.website.whatsapp || s.website.contactPhone}.`, s.website.contactEmail && `Email ${s.website.contactEmail}.`]
        .filter(Boolean)
        .join(" ") || "",
    ]);
  }

  const owner = s.website.notifyEmail || s.website.contactEmail;
  if (owner) {
    const prefix = issue === "amount" ? "⚠ Check amount — " : issue === "clash" ? "⚠ Date clash — " : "";
    await sendEmail(owner, `${prefix}New website booking ${b.reference}: ${b.guestName}`, [
      issue === "amount"
        ? "A payment came in, but the amount Pesapal reports doesn't match the price of the stay. Check it in your Pesapal dashboard before confirming."
        : issue === "clash"
          ? "A guest paid after their hold expired and the dates had been taken. Contact them to move dates or refund."
          : "A new booking was paid on your website.",
      "",
      ["Reference", b.reference!],
      ["Home", p?.name ?? ""],
      ["Dates", `${prettyDate(b.checkIn)} → ${prettyDate(b.checkOut)}`],
      ["Guest", b.guestName],
      ["Guests", String(b.guests)],
      ["Phone", b.guestPhone ?? ""],
      ["Email", b.guestEmail ?? ""],
      ["Paid", `${total}${b.payment?.method ? ` (${b.payment.method})` : ""}`],
      ...(b.notes ? [["Notes", b.notes] as [string, string]] : []),
    ]);
  }
}

/* ------------------------------------------------------------------ */
/* Retry: guest's card failed, or they came back after the hold ended  */
/* ------------------------------------------------------------------ */
export async function retryPayment(reference: string, token: string, baseUrl: string) {
  const cfg = paymentConfig();

  const held = await mutate((d) => {
    const b = d.bookings.find((x) => x.reference === reference && x.source === "website" && safeEqual(x.guestToken, token));
    if (!b || !b.payment) return { error: "We couldn't find that booking." };
    if (b.payment.status === "paid") return { error: "This booking is already paid." };
    const p = d.properties.find((x) => x.id === b.propertyId);
    if (!p) return { error: "This home is no longer available." };
    // pay the same way as before if that's still offered, otherwise whichever way is
    const w = d.settings.website;
    const manualOk = manualPaymentsReady(w);
    const manual = b.payment.provider === "manual" ? manualOk || !cfg.provider : !cfg.provider && manualOk;
    if (manual ? !manualOk : !cfg.provider) return { error: "Online payment isn't available right now. Please contact us to book." };
    const now = new Date();
    const nowIso = now.toISOString();
    const taken = d.bookings.some(
      (o) => o.id !== b.id && o.propertyId === b.propertyId && isBlocking(o, nowIso) && o.checkIn < b.checkOut && b.checkIn < o.checkOut,
    );
    if (taken) return { error: "Sorry, those dates have since been booked by someone else." };
    if (b.checkIn < today()) return { error: "The check-in date has passed. Please start a new booking." };
    b.status = "pending";
    b.holdExpiresAt = new Date(now.getTime() + (manual ? w.manualPayments.holdHours * 3_600_000 : w.holdMinutes * 60_000)).toISOString();
    b.platformFee = manual ? 0 : Math.round((b.payment.amount * w.paymentFeePercent) / 100);
    const fresh = { status: "pending" as const, currency: d.settings.currency, issue: undefined, message: undefined, guestCode: undefined, guestPaidFrom: undefined, reportedAt: undefined };
    b.payment = manual
      ? { ...b.payment, ...fresh, provider: "manual", method: MANUAL_METHOD, trackingId: undefined }
      : { ...b.payment, ...fresh, provider: cfg.provider!, method: undefined };
    if (manual) {
      d.events.push(
        event(
          "website-booking-requested",
          `Waiting for payment · ${b.guestName}`,
          `${p.name}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}. Held again so they can pay ${money(b.payment.amount, d.settings.currency, d.settings.locale)} by Lipa Namba or bank transfer.`,
          b,
        ),
      );
    }
    return { booking: structuredClone(b), property: p, currency: d.settings.currency, manual };
  });
  if ("error" in held) return { error: held.error };

  if (held.manual) {
    await sendManualInstructions(held.booking, held.property, baseUrl);
    return { redirectUrl: confirmationUrl(baseUrl, held.booking) };
  }

  try {
    const checkout = await createCheckout(cfg.provider!, held.booking, held.property, held.booking.payment!.amount, held.currency, baseUrl);
    await mutate((d) => {
      const b = d.bookings.find((x) => x.id === held.booking.id);
      if (b?.payment) b.payment.trackingId = checkout.trackingId;
    });
    return { redirectUrl: checkout.redirectUrl };
  } catch (e) {
    console.error("[booking] retry failed:", (e as Error).message);
    return { error: "We couldn't start the card payment. No money was taken — please try again in a minute." };
  }
}

/* ------------------------------------------------------------------ */
/* Lipa Namba / bank transfer: the guest pays, the owner confirms      */
/* ------------------------------------------------------------------ */
const overlapsOther = (d: { bookings: Booking[] }, b: Booking, nowIso: string) =>
  d.bookings.some((o) => o.id !== b.id && o.propertyId === b.propertyId && isBlocking(o, nowIso) && o.checkIn < b.checkOut && b.checkIn < o.checkOut);

/**
 * The guest says they've paid and gives the transaction code from their SMS or receipt.
 * Their dates then stay held until the owner has checked (even past the original hold),
 * because money may already have left their account.
 */
export async function reportManualPayment(reference: string, token: string, rawCode: unknown, rawFrom: unknown) {
  const code = clean(rawCode, 40).toUpperCase();
  const paidFrom = clean(rawFrom, 80);
  if (code.length < 4) return { error: "Enter the transaction code from your payment SMS or bank receipt." };

  let notify: { b: Booking; p?: Property; taken: boolean } | null = null;
  const r = await mutate((d) => {
    const b = d.bookings.find((x) => x.reference === reference && x.source === "website" && safeEqual(x.guestToken, token));
    if (!b?.payment || b.payment.provider !== "manual") return { error: "We couldn't find that booking." };
    if (b.payment.status === "paid") return { ok: true as const };
    const nowIso = new Date().toISOString();
    const p = d.properties.find((x) => x.id === b.propertyId);
    const taken = overlapsOther(d, b, nowIso);
    const repeat = b.payment.guestCode === code && b.payment.status === "pending";
    b.payment.guestCode = code;
    b.payment.guestPaidFrom = paidFrom || undefined;
    b.payment.reportedAt = nowIso;
    // money may have been sent for nights that are no longer free: the owner must sort it out
    b.payment.issue = taken ? "clash" : undefined;
    if (!taken) {
      b.status = "pending";
      b.payment.status = "pending";
      b.payment.message = undefined;
      b.holdExpiresAt = undefined;
    }
    if (!repeat) {
      const amount = money(b.payment.amount, d.settings.currency, d.settings.locale);
      d.events.push(
        event(
          "website-payment-reported",
          taken ? `Says they paid, but dates are taken · ${b.guestName}` : `Check payment · ${b.guestName}`,
          `${p?.name ?? "Property"}, ${prettyDate(b.checkIn)} – ${prettyDate(b.checkOut)}. Says they paid ${amount}, code ${code}${paidFrom ? `, from ${paidFrom}` : ""}. ${
            taken
              ? "Their hold had ended and the dates were booked. Check the payment, then contact them to move dates or refund."
              : "Check your Lipa Namba or bank statement, then open the booking and mark it paid."
          }`,
          b,
        ),
      );
      notify = { b: structuredClone(b), p, taken };
    }
    return { ok: true as const };
  });
  if ("error" in r) return { error: r.error };
  if (notify) await sendReportEmail(notify);
  return { ok: true };
}

/** Owner: the money arrived. Confirms the booking exactly like a card payment would. */
export async function confirmManualPayment(bookingId: string) {
  const { data } = await readStore();
  const b = data.bookings.find((x) => x.id === bookingId);
  if (!b?.payment || b.payment.provider !== "manual") return { error: "Only Lipa Namba / bank transfer bookings can be marked paid here." };
  if (b.payment.status === "paid") return { ok: true };
  await applyPaymentResult(bookingId, { status: "paid", method: MANUAL_METHOD, confirmationCode: b.payment.guestCode });
  return { ok: true };
}

/** Owner: no money arrived. Releases the dates and lets the guest know. */
export async function rejectManualPayment(bookingId: string) {
  let notify: { b: Booking; p?: Property } | null = null;
  const r = await mutate((d) => {
    const b = d.bookings.find((x) => x.id === bookingId);
    if (!b?.payment || b.payment.provider !== "manual") return { error: "Only Lipa Namba / bank transfer bookings can be released here." };
    if (b.payment.status === "paid") return { error: "This booking is marked paid. To undo it, cancel the booking and refund the guest." };
    b.status = "cancelled";
    b.payment.status = "failed";
    b.payment.message = "Payment not received";
    b.payment.issue = undefined;
    b.holdExpiresAt = undefined;
    notify = { b: structuredClone(b), p: d.properties.find((x) => x.id === b.propertyId) };
    return { ok: true as const };
  });
  if ("error" in r) return { error: r.error };
  if (notify) await sendNotReceivedEmail(notify);
  return { ok: true };
}

/** Where to send the money, as email lines. */
function manualPaymentLines(w: WebsiteSettings): (string | [string, string])[] {
  const out: (string | [string, string])[] = [];
  for (const a of w.manualPayments.accounts.filter((x) => x.number.trim())) {
    out.push([a.label || (a.kind === "bank" ? "Bank account" : "Lipa Namba"), [a.number, a.name && `(${a.name})`].filter(Boolean).join(" ")]);
    if (a.details) out.push(a.details);
  }
  if (w.manualPayments.note) out.push("", w.manualPayments.note);
  return out;
}

function contactLine(w: WebsiteSettings) {
  return (
    [w.contactPhone && `Questions? Call or WhatsApp ${w.whatsapp || w.contactPhone}.`, w.contactEmail && `Email ${w.contactEmail}.`].filter(Boolean).join(" ") || ""
  );
}

async function sendManualInstructions(b: Booking, p: Property, baseUrl: string) {
  if (!emailEnabled()) return;
  const { data } = await readStore();
  const s = data.settings;
  const amount = money(b.payment!.amount, s.currency, s.locale);
  const link = confirmationUrl(baseUrl, b);
  const stay: [string, string][] = [
    ["Booking reference", b.reference!],
    ["Home", p.name],
    ["Check-in", `${prettyDate(b.checkIn, true)} from ${b.checkInTime}`],
    ["Check-out", `${prettyDate(b.checkOut, true)} by ${b.checkOutTime}`],
    ["Guests", String(b.guests)],
    ["Amount to pay", amount],
  ];
  if (b.guestEmail) {
    await sendEmail(b.guestEmail, `Complete your booking at ${p.name} (${b.reference})`, [
      `Hi ${b.guestName.split(" ")[0]},`,
      `Your dates are held for ${s.website.manualPayments.holdHours} hours. To confirm your booking, please pay ${amount} to:`,
      "",
      ...manualPaymentLines(s.website),
      "",
      ...stay,
      "",
      `After paying, enter the transaction code from your SMS or receipt on your booking page: ${link}`,
      contactLine(s.website),
    ]);
  }
  const owner = s.website.notifyEmail || s.website.contactEmail;
  if (owner) {
    await sendEmail(owner, `Booking request ${b.reference}: ${b.guestName} (waiting for payment)`, [
      "A guest booked on your website and will pay by Lipa Namba or bank transfer. Their dates are held. Confirm the booking in the portal once the money arrives.",
      "",
      ...stay,
      ["Guest", b.guestName],
      ["Phone", b.guestPhone ?? ""],
      ["Email", b.guestEmail ?? ""],
    ]);
  }
}

async function sendReportEmail({ b, p, taken }: { b: Booking; p?: Property; taken: boolean }) {
  if (!emailEnabled()) return;
  const { data } = await readStore();
  const s = data.settings;
  const owner = s.website.notifyEmail || s.website.contactEmail;
  if (!owner) return;
  await sendEmail(owner, `${taken ? "⚠ " : ""}Check payment for ${b.reference}: ${b.guestName}`, [
    taken
      ? "The guest says they paid, but their hold had ended and the dates were booked by someone else. Check the payment, then contact them to move dates or refund."
      : "The guest says they've paid. Check your Lipa Namba or bank statement, then open the booking in the portal and mark it paid.",
    "",
    ["Reference", b.reference!],
    ["Home", p?.name ?? ""],
    ["Dates", `${prettyDate(b.checkIn)} → ${prettyDate(b.checkOut)}`],
    ["Amount", money(b.payment!.amount, s.currency, s.locale)],
    ["Transaction code", b.payment!.guestCode ?? ""],
    ["Paid from", b.payment!.guestPaidFrom ?? ""],
    ["Guest", `${b.guestName}, ${b.guestPhone ?? ""}`],
  ]);
}

async function sendNotReceivedEmail({ b, p }: { b: Booking; p?: Property }) {
  if (!emailEnabled() || !b.guestEmail) return;
  const { data } = await readStore();
  const s = data.settings;
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, "");
  await sendEmail(b.guestEmail, `About your booking ${b.reference} at ${p?.name ?? s.businessName}`, [
    `Hi ${b.guestName.split(" ")[0]},`,
    "We haven't received a payment for this booking, so the dates have been released.",
    "If you did pay, please send us your payment receipt or transaction code and we'll sort it out straight away.",
    "",
    ["Booking reference", b.reference!],
    ...(base ? [`Your booking page: ${confirmationUrl(base, b)}`] : []),
    contactLine(s.website),
  ]);
}

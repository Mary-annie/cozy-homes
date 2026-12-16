"use client";

import { Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { quoteStay, takenNights } from "@/lib/pricing";
import type { DateStr, Property } from "@/lib/types";
import { formatMoney, niceDate, nightsLabel } from "./format";
import { RangeCalendar, type Range } from "./RangeCalendar";

type P = Pick<Property, "id" | "slug" | "name" | "nightlyRate" | "cleaningFee" | "maxGuests" | "minNights">;

/**
 * Property page body: the server-rendered details on the left with the
 * availability calendar under them, and the price panel on the right.
 */
export function StayBooking({
  property: p,
  ranges,
  today,
  currency,
  locale,
  bookingOpen,
  closedReason,
  initial,
  children,
}: {
  property: P;
  ranges: { checkIn: DateStr; checkOut: DateStr }[];
  today: DateStr;
  currency: string;
  locale: string;
  bookingOpen: boolean;
  closedReason?: string;
  initial: { checkIn: string; checkOut: string; guests: number };
  children: React.ReactNode;
}) {
  const taken = useMemo(() => takenNights(ranges), [ranges]);
  const [range, setRange] = useState<Range>(() => {
    const ok = /^\d{4}-\d{2}-\d{2}$/;
    return {
      checkIn: ok.test(initial.checkIn) ? initial.checkIn : null,
      checkOut: ok.test(initial.checkOut) ? initial.checkOut : null,
    };
  });
  const [guests, setGuests] = useState(() => Math.min(p.maxGuests, Math.max(1, initial.guests)));
  const money = (n: number) => formatMoney(n, currency, locale);
  const priced = p.nightlyRate > 0;

  const full = { ...p, minNights: p.minNights } as Property;
  const q = range.checkIn && range.checkOut ? quoteStay(full, range.checkIn, range.checkOut, guests, ranges, today) : null;
  const href = q?.ok ? `/book/${p.slug}?checkIn=${range.checkIn}&checkOut=${range.checkOut}&guests=${guests}` : null;

  const panel = (
    <div className="rounded-[24px] border border-site-line bg-site-card p-6 shadow-[0_24px_50px_-36px_rgba(16,36,31,0.55)]">
      {priced ? (
        <p className="tnum">
          <span className="site-display text-3xl font-semibold">{money(p.nightlyRate)}</span>
          <span className="text-site-muted"> a night</span>
        </p>
      ) : (
        <p className="site-display text-2xl font-semibold">Price on request</p>
      )}

      <a href="#dates" className="mt-5 grid grid-cols-2 overflow-hidden rounded-xl border border-site-line text-left hover:border-site-ink">
        <span className="border-r border-site-line px-4 py-3">
          <span className="block text-xs text-site-muted">Check-in</span>
          <span className="block font-medium">{range.checkIn ? niceDate(range.checkIn) : "Add date"}</span>
        </span>
        <span className="px-4 py-3">
          <span className="block text-xs text-site-muted">Check-out</span>
          <span className="block font-medium">{range.checkOut ? niceDate(range.checkOut) : "Add date"}</span>
        </span>
      </a>

      <div className="mt-3 flex items-center justify-between rounded-xl border border-site-line px-4 py-3">
        <span>
          <span className="block text-xs text-site-muted">Guests</span>
          <span className="tnum font-medium">{guests}</span>
          <span className="text-sm text-site-muted"> of {p.maxGuests} max</span>
        </span>
        <span className="flex gap-2">
          <button
            type="button"
            aria-label="Fewer guests"
            onClick={() => setGuests((g) => Math.max(1, g - 1))}
            disabled={guests <= 1}
            className="flex size-9 items-center justify-center rounded-full border border-site-line hover:border-site-ink disabled:opacity-30"
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="More guests"
            onClick={() => setGuests((g) => Math.min(p.maxGuests, g + 1))}
            disabled={guests >= p.maxGuests}
            className="flex size-9 items-center justify-center rounded-full border border-site-line hover:border-site-ink disabled:opacity-30"
          >
            <Plus className="size-4" />
          </button>
        </span>
      </div>

      {priced && q && q.nights > 0 && (
        <dl className="tnum mt-5 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-site-muted">
              {money(p.nightlyRate)} × {nightsLabel(q.nights)}
            </dt>
            <dd>{money(p.nightlyRate * q.nights)}</dd>
          </div>
          {p.cleaningFee > 0 && (
            <div className="flex justify-between">
              <dt className="text-site-muted">Cleaning fee</dt>
              <dd>{money(p.cleaningFee)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-site-line pt-3 text-base font-semibold">
            <dt>Total</dt>
            <dd>{money(q.total)}</dd>
          </div>
        </dl>
      )}

      {priced && q && !q.ok && <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{q.error}</p>}

      {!priced ? (
        <p className="mt-5 rounded-lg bg-site-sea p-3 text-sm">
          Online booking for this home opens soon. Contact us below with your dates for a price.
        </p>
      ) : bookingOpen ? (
        href ? (
          <Link
            href={href}
            className="mt-5 block rounded-xl bg-site-pine px-5 py-3.5 text-center font-semibold text-white transition-colors hover:bg-site-deep"
          >
            Continue to book
          </Link>
        ) : (
          <a href="#dates" className="mt-5 block rounded-xl bg-site-ink/10 px-5 py-3.5 text-center font-semibold text-site-ink/70">
            {range.checkIn && !range.checkOut ? "Choose your check-out date" : "Choose your dates"}
          </a>
        )
      ) : (
        <p className="mt-5 rounded-lg bg-site-sea p-3 text-sm">{closedReason}</p>
      )}
      {priced && <p className="mt-3 text-center text-xs text-site-muted">You won&apos;t be charged until the next step.</p>}
    </div>
  );

  return (
    <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-12">
        {children}
        <section id="dates" className="scroll-mt-6">
          <h2 className="site-display text-3xl font-semibold">Choose your dates</h2>
          <p className="mt-2 text-site-muted">
            Crossed-out days are already booked.
            {p.minNights > 1 ? ` Stays here are at least ${p.minNights} nights.` : ""}
          </p>
          <div className="mt-6 max-w-2xl rounded-[24px] border border-site-line bg-site-card p-5">
            <RangeCalendar value={range} onChange={setRange} today={today} taken={taken} minNights={p.minNights} />
            {(range.checkIn || range.checkOut) && (
              <button
                type="button"
                onClick={() => setRange({ checkIn: null, checkOut: null })}
                className="mt-4 text-sm text-site-muted underline-offset-4 hover:underline"
              >
                Clear dates
              </button>
            )}
          </div>
        </section>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-6">{panel}</div>
      </aside>

      {/* phone: compact bar fixed to the bottom, full panel above the calendar */}
      <div className="lg:hidden">{panel}</div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-site-line bg-site-card/95 px-4 py-3 backdrop-blur lg:hidden">
        <p className="tnum text-sm">
          {q?.ok ? (
            <>
              <span className="font-semibold">{money(q.total)}</span>
              <span className="text-site-muted"> for {nightsLabel(q.nights)}</span>
            </>
          ) : priced ? (
            <>
              <span className="font-semibold">{money(p.nightlyRate)}</span>
              <span className="text-site-muted"> a night</span>
            </>
          ) : (
            <span className="font-semibold">Price on request</span>
          )}
        </p>
        {!priced ? (
          <a href="#contact" className="rounded-xl border border-site-ink px-4 py-2.5 font-medium">
            Contact us
          </a>
        ) : bookingOpen && href ? (
          <Link href={href} className="rounded-xl bg-site-pine px-5 py-2.5 font-semibold text-white">
            Book
          </Link>
        ) : (
          <a href="#dates" className="rounded-xl border border-site-ink px-4 py-2.5 font-medium">
            Choose dates
          </a>
        )}
      </div>
    </div>
  );
}

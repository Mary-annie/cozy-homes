"use client";

import { BedDouble, CalendarDays, Minus, Plus, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Property } from "@/lib/types";
import { formatMoney, niceDate, nightsLabel } from "./format";
import { PropertyImage } from "./HomeArt";
import { RangeCalendar, type Range } from "./RangeCalendar";

type Home = Pick<
  Property,
  "id" | "slug" | "name" | "city" | "type" | "color" | "photos" | "bedrooms" | "maxGuests" | "nightlyRate" | "minNights"
> & { headline: string; amenities: string[] };

type Result = Record<string, { ok: boolean; error?: string; total: number; nights: number }>;

export function HomesBrowser({
  homes,
  today,
  currency,
  locale,
  bookingOpen,
}: {
  homes: Home[];
  today: string;
  currency: string;
  locale: string;
  bookingOpen: boolean;
}) {
  const [range, setRange] = useState<Range>({ checkIn: null, checkOut: null });
  const [guests, setGuests] = useState(2);
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const money = (n: number) => formatMoney(n, currency, locale);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const search = async () => {
    if (!range.checkIn || !range.checkOut) {
      setOpen(true);
      return;
    }
    setLoading(true);
    setError(null);
    const q = new URLSearchParams({ checkIn: range.checkIn, checkOut: range.checkOut, guests: String(guests) });
    const r = await fetch(`/api/public/availability?${q}`).catch(() => null);
    setLoading(false);
    if (!r?.ok) return setError("We couldn't check availability just now. Please try again.");
    setResults(((await r.json()) as { results: Result }).results);
    document.getElementById("homes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const clear = () => {
    setRange({ checkIn: null, checkOut: null });
    setResults(null);
  };

  const query = range.checkIn && range.checkOut ? `?checkIn=${range.checkIn}&checkOut=${range.checkOut}&guests=${guests}` : "";
  const sorted = results ? [...homes].sort((a, b) => Number(results[b.id]?.ok) - Number(results[a.id]?.ok)) : homes;
  const freeCount = results ? homes.filter((h) => results[h.id]?.ok).length : 0;

  return (
    <>
      {/* search */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* z-20: the fade-in animation makes this its own layer, so the date picker inside it
            must sit above the home photos that come later on the page */}
        <div ref={popRef} className="site-rise relative z-20 [animation-delay:220ms]">
          <div className="flex flex-col gap-2 rounded-2xl border border-site-line bg-site-card p-2 shadow-[0_18px_40px_-28px_rgba(16,36,31,0.45)] sm:flex-row sm:items-stretch">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="flex flex-1 items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-site-paper"
              aria-expanded={open}
            >
              <CalendarDays className="size-5 shrink-0 text-site-pine" />
              <span>
                <span className="block text-xs text-site-muted">Dates</span>
                <span className="block font-medium">
                  {range.checkIn ? niceDate(range.checkIn) : "Check-in"} – {range.checkOut ? niceDate(range.checkOut) : "Check-out"}
                </span>
              </span>
            </button>
            <div className="flex items-center gap-3 rounded-xl px-4 py-3 sm:border-l sm:border-site-line">
              <Users className="size-5 shrink-0 text-site-pine" />
              <span className="mr-auto">
                <span className="block text-xs text-site-muted">Guests</span>
                <span className="tnum block font-medium">{guests}</span>
              </span>
              <button
                type="button"
                aria-label="Fewer guests"
                onClick={() => setGuests((g) => Math.max(1, g - 1))}
                className="flex size-8 items-center justify-center rounded-full border border-site-line hover:border-site-ink"
              >
                <Minus className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="More guests"
                onClick={() => setGuests((g) => Math.min(16, g + 1))}
                className="flex size-8 items-center justify-center rounded-full border border-site-line hover:border-site-ink"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={search}
              disabled={loading}
              className="rounded-xl bg-site-pine px-6 py-3 font-semibold text-white transition-colors hover:bg-site-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-pine disabled:opacity-60"
            >
              {loading ? "Checking…" : "Check availability"}
            </button>
          </div>

          {open && (
            <div className="absolute inset-x-0 top-full z-30 mt-2 rounded-2xl border border-site-line bg-site-card p-5 shadow-2xl md:right-auto md:w-[640px]">
              <RangeCalendar today={today} value={range} onChange={(r) => setRange(r)} />
              <div className="mt-4 flex items-center justify-between border-t border-site-line pt-4 text-sm">
                <button type="button" onClick={clear} className="text-site-muted underline-offset-4 hover:underline">
                  Clear dates
                </button>
                <button
                  type="button"
                  disabled={!range.checkIn || !range.checkOut}
                  onClick={() => {
                    setOpen(false);
                    search();
                  }}
                  className="rounded-lg bg-site-pine px-4 py-2 font-medium text-white disabled:opacity-40"
                >
                  Show available homes
                </button>
              </div>
            </div>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      </section>

      {/* homes */}
      <section id="homes" className="mx-auto mt-14 max-w-6xl scroll-mt-6 px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="site-display text-4xl font-semibold">
            {results
              ? homes.length === 1
                ? freeCount
                  ? "Free for your dates"
                  : "Not available for those dates"
                : freeCount
                  ? `${freeCount} of ${homes.length} homes free for your dates`
                  : "Nothing free for those dates"
              : homes.length === 1
                ? "Where you'll stay"
                : "Our homes"}
          </h2>
          {results && (
            <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-sm text-site-muted hover:text-site-ink">
              <X className="size-4" /> Clear dates
            </button>
          )}
        </div>

        {homes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-site-line p-10 text-center text-site-muted">
            Our homes will be listed here soon.
          </p>
        ) : (
          <ul className={homes.length === 1 ? "" : "grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3"}>
            {sorted.map((h) => {
              const r = results?.[h.id];
              const unavailable = r && !r.ok;
              return (
                <li key={h.id} className={unavailable ? "opacity-55" : undefined}>
                  <Link
                    href={`/stays/${h.slug}${query}`}
                    className={`group block focus-visible:outline-none ${homes.length === 1 ? "grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-center" : ""}`}
                  >
                    <div
                      className={`relative overflow-hidden rounded-[28px] ring-site-pine ring-offset-4 ring-offset-site-paper group-focus-visible:ring-2 ${homes.length === 1 ? "aspect-[3/2]" : "aspect-[4/5]"}`}
                    >
                      <PropertyImage property={h} className="size-full transition-transform duration-500 group-hover:scale-[1.03]" />
                      {r && (
                        <span
                          className={`absolute top-4 left-4 rounded-full px-3 py-1.5 text-sm font-medium ${
                            r.ok ? "bg-site-sun text-site-ink" : "bg-white/90 text-site-ink"
                          }`}
                        >
                          {r.ok ? `${nightsLabel(r.nights)} for ${money(r.total)}` : r.error?.startsWith("Some") ? "Booked those nights" : r.error?.startsWith("Prices") ? "Ask us for a price" : "Not available"}
                        </span>
                      )}
                    </div>
                    <div className={homes.length === 1 ? "lg:py-4" : ""}>
                    <div className="mt-4 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="site-display text-2xl leading-tight font-semibold group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
                          {h.name}
                        </h3>
                        <p className="mt-1 text-site-muted">{h.city}</p>
                      </div>
                      <p className="tnum shrink-0 pt-1 text-right">
                        {h.nightlyRate > 0 ? (
                          <>
                            <span className="font-semibold">{money(h.nightlyRate)}</span>
                            <span className="block text-sm text-site-muted">a night</span>
                          </>
                        ) : (
                          <span className="text-sm text-site-muted">Price on request</span>
                        )}
                      </p>
                    </div>
                    {h.headline && <p className="mt-2 leading-relaxed text-site-muted">{h.headline}</p>}
                    <p className="mt-3 flex gap-4 text-sm text-site-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <BedDouble className="size-4" /> {h.bedrooms} bedroom{h.bedrooms === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="size-4" /> Sleeps {h.maxGuests}
                      </span>
                    </p>
                    {homes.length === 1 && h.amenities.length > 0 && (
                      <ul className="mt-5 flex flex-wrap gap-2">
                        {h.amenities.slice(0, 8).map((a) => (
                          <li key={a} className="rounded-full border border-site-line px-3 py-1 text-sm text-site-ink/80">
                            {a}
                          </li>
                        ))}
                      </ul>
                    )}
                    {r && !r.ok && r.error && !r.error.startsWith("Some") && <p className="mt-2 text-sm text-site-muted">{r.error}</p>}
                    {homes.length === 1 && (
                      <span className="mt-6 inline-block rounded-xl bg-site-pine px-5 py-3 font-semibold text-white transition-colors group-hover:bg-site-deep">
                        See photos and dates
                      </span>
                    )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {!bookingOpen && (
          <p className="mt-10 rounded-xl bg-site-sea p-4 text-site-ink">
            Online booking is paused at the moment. Please contact us below to check dates.
          </p>
        )}
      </section>
    </>
  );
}

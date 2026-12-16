"use client";

import { ChevronLeft, ChevronRight, LogIn, LogOut, Plus } from "lucide-react";
import { useState } from "react";
import { BookingForm } from "@/components/forms";
import { Badge, Button, Card, IconButton, PageHeader, PropertyDot, Segmented, cn } from "@/components/ui";
import {
  addMonths,
  diffDays,
  eachDay,
  monthLabel,
  parse,
  prettyDate,
  startOfMonth,
  today,
  weekday,
} from "@/lib/dates";
import { bookingStatusMeta } from "@/lib/labels";
import { isActiveBooking, upcomingMovements } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

const CELL = 40;

function CalendarPage() {
  const { scoped, scopedProperties, propertyById } = useStore();
  const t = today();
  const [month, setMonth] = useState(startOfMonth(t));
  const [view, setView] = useState<"timeline" | "agenda">("timeline");
  const [showCancelled, setShowCancelled] = useState(false);
  const [editing, setEditing] = useState<Partial<Booking> | null | undefined>(undefined);

  const end = addMonths(month, 1);
  const days = eachDay(month, end);
  const bookings = scoped("bookings").filter((b) => showCancelled || isActiveBooking(b));

  const evs = upcomingMovements(scoped("bookings"), month, days.length);
  const byDay = new Map<string, typeof evs>();
  for (const e of evs) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const agenda = [...byDay.entries()];

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Check-in and check-out schedule across your properties"
        actions={
          <>
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "timeline", label: "Timeline" },
                { value: "agenda", label: "Check-in / out list" },
              ]}
            />
            <Button onClick={() => setEditing({ checkIn: t })}>
              <Plus className="size-4" /> New booking
            </Button>
          </>
        }
      />

      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-4 py-3">
          <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <h2 className="min-w-36 text-center font-display text-lg font-semibold">{monthLabel(month, "long")}</h2>
          <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight className="size-4" />
          </IconButton>
          <Button variant="secondary" size="sm" onClick={() => setMonth(startOfMonth(t))}>
            Today
          </Button>
          <label className="ml-auto flex items-center gap-2 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => setShowCancelled(e.target.checked)}
              className="accent-brand-700"
            />
            Show cancelled
          </label>
        </div>

        {view === "timeline" ? (
          <div className="scroll-thin overflow-x-auto">
            <div style={{ width: 200 + days.length * CELL }} className="relative">
              {/* header */}
              <div className="flex border-b border-stone-200 bg-stone-50">
                <div className="sticky left-0 z-10 w-[200px] shrink-0 border-r border-stone-200 bg-stone-50 px-4 py-2 text-xs font-medium text-stone-500 uppercase">
                  Property
                </div>
                {days.map((d) => {
                  const wd = weekday(d);
                  const isToday = d === t;
                  return (
                    <div
                      key={d}
                      style={{ width: CELL }}
                      className={cn(
                        "shrink-0 py-1.5 text-center",
                        (wd === 0 || wd === 6) && "bg-stone-100",
                      )}
                    >
                      <p className="text-[10px] text-stone-400 uppercase">
                        {"SMTWTFS"[wd]}
                      </p>
                      <p
                        className={cn(
                          "tnum mx-auto flex size-6 items-center justify-center rounded-full text-xs font-medium",
                          isToday ? "bg-clay-500 text-white" : "text-stone-700",
                        )}
                      >
                        {Number(d.slice(8))}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* rows */}
              {scopedProperties.map((p) => {
                const rowBookings = bookings.filter(
                  (b) => b.propertyId === p.id && parse(b.checkIn) < parse(end) && parse(b.checkOut) > parse(month),
                );
                return (
                  <div key={p.id} className="flex border-b border-stone-100">
                    <div className="sticky left-0 z-10 flex w-[200px] shrink-0 items-center gap-2 border-r border-stone-200 bg-white px-4 py-3">
                      <PropertyDot color={p.color} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <p className="truncate text-xs text-stone-500">{p.city}</p>
                      </div>
                    </div>
                    <div className="relative" style={{ width: days.length * CELL, height: 60 }}>
                      {/* clickable day cells */}
                      <div className="absolute inset-0 flex">
                        {days.map((d) => {
                          const wd = weekday(d);
                          return (
                            <button
                              key={d}
                              aria-label={`New booking at ${p.name} on ${prettyDate(d)}`}
                              onClick={() => setEditing({ propertyId: p.id, checkIn: d })}
                              style={{ width: CELL }}
                              className={cn(
                                "h-full shrink-0 border-r border-stone-100 transition-colors hover:bg-brand-50",
                                (wd === 0 || wd === 6) && "bg-stone-50",
                                d === t && "bg-clay-50",
                              )}
                            />
                          );
                        })}
                      </div>
                      {/* bars: half-day convention (arrive afternoon, leave morning) */}
                      {rowBookings.map((b) => {
                        const startsInside = parse(b.checkIn) >= parse(month);
                        const endsInside = parse(b.checkOut) <= parse(end);
                        const startOff = startsInside ? diffDays(month, b.checkIn) + 0.5 : 0;
                        const endOff = endsInside ? diffDays(month, b.checkOut) + 0.5 : days.length;
                        const cancelled = b.status === "cancelled";
                        return (
                          <button
                            key={b.id}
                            onClick={() => setEditing(b)}
                            title={`${b.guestName} · ${prettyDate(b.checkIn)} → ${prettyDate(b.checkOut)} · ${bookingStatusMeta[b.status].label}`}
                            className={cn(
                              "absolute top-2.5 flex h-10 items-center overflow-hidden px-2 text-left text-xs text-white shadow-sm ring-2 ring-white transition hover:brightness-110",
                              startsInside ? "rounded-l-lg" : "",
                              endsInside ? "rounded-r-lg" : "",
                              cancelled && "opacity-40 line-through",
                              b.status === "pending" && "bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgba(255,255,255,.25)_6px_12px)]",
                            )}
                            style={{
                              left: startOff * CELL,
                              width: Math.max(CELL * 0.5, (endOff - startOff) * CELL - 2),
                              backgroundColor: p.color,
                            }}
                          >
                            <span className="truncate font-medium">
                              {(endOff - startOff) * CELL < 70 ? b.guestName.split(" ")[0] : b.guestName}
                            </span>
                            {(endOff - startOff) * CELL >= 90 && (
                              <span className="ml-1.5 shrink-0 opacity-80">{diffDays(b.checkIn, b.checkOut)}n</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-4 px-4 py-3 text-xs text-stone-500">
              <span>Bars start at check-in afternoon and end at check-out morning.</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-6 rounded bg-stone-500 bg-[repeating-linear-gradient(135deg,transparent_0_4px,rgba(255,255,255,.35)_4px_8px)]" />
                Striped = pending
              </span>
              <span>Click an empty day to add a booking.</span>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {agenda.length === 0 && (
              <p className="py-12 text-center text-sm text-stone-500">No check-ins or check-outs this month.</p>
            )}
            {agenda.map(([date, evs]) => (
              <div key={date} className={cn("grid gap-3 px-4 py-4 sm:grid-cols-[140px_1fr]", date === t && "bg-clay-50/50")}>
                <div>
                  <p className="font-medium">{prettyDate(date, true)}</p>
                  {date === t && <Badge tone="amber">Today</Badge>}
                </div>
                <ul className="space-y-2">
                  {evs.map((ev) => {
                    const p = propertyById(ev.booking.propertyId);
                    const b = ev.booking;
                    return (
                      <li key={ev.type + b.id}>
                        <button
                          onClick={() => setEditing(b)}
                          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-stone-200 px-3 py-2 text-left text-sm hover:bg-stone-50"
                        >
                          {ev.type === "in" ? (
                            <span className="inline-flex w-24 items-center gap-1.5 font-medium text-brand-700">
                              <LogIn className="size-4" /> {b.checkInTime}
                            </span>
                          ) : (
                            <span className="inline-flex w-24 items-center gap-1.5 font-medium text-clay-600">
                              <LogOut className="size-4" /> {b.checkOutTime}
                            </span>
                          )}
                          <span className="font-medium">{b.guestName}</span>
                          <span className="text-stone-500">
                            {b.guests} guest{b.guests > 1 ? "s" : ""} · {b.channel}
                          </span>
                          <span className="ml-auto inline-flex items-center gap-1.5 text-stone-600">
                            {p && <PropertyDot color={p.color} />} {p?.name}
                          </span>
                          <Badge tone={bookingStatusMeta[b.status].tone}>{bookingStatusMeta[b.status].label}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      {editing !== undefined && <BookingForm initial={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

export default portalPage(CalendarPage);

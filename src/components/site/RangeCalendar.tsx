"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { addDays, addMonths, daysInMonth, parse, startOfMonth, weekday } from "@/lib/dates";
import type { DateStr } from "@/lib/types";

export interface Range {
  checkIn: DateStr | null;
  checkOut: DateStr | null;
}

const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function monthName(d: DateStr) {
  return new Date(parse(d)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Date-range picker. Struck-through days are nights that are already booked.
 * A stay can end on the morning of a booked night (check-out day), but can't
 * run through one.
 */
export function RangeCalendar({
  value,
  onChange,
  today,
  taken,
  months = 2,
  minNights = 1,
}: {
  value: Range;
  onChange: (r: Range) => void;
  today: DateStr;
  taken?: Set<DateStr>;
  months?: 1 | 2;
  minNights?: number;
}) {
  const [first, setFirst] = useState(() => startOfMonth(value.checkIn ?? today));
  const [hover, setHover] = useState<DateStr | null>(null);
  const takenSet = useMemo(() => taken ?? new Set<DateStr>(), [taken]);

  const selectingEnd = Boolean(value.checkIn && !value.checkOut);
  // first taken night after the chosen check-in limits how far the stay can run
  const limit = useMemo(() => {
    if (!value.checkIn || value.checkOut) return null;
    for (let i = 0; i < 400; i++) {
      const d = addDays(value.checkIn, i);
      if (takenSet.has(d)) return d;
    }
    return null;
  }, [value.checkIn, value.checkOut, takenSet]);

  const click = (d: DateStr) => {
    if (selectingEnd && value.checkIn) {
      if (parse(d) <= parse(value.checkIn)) return onChange({ checkIn: takenSet.has(d) ? null : d, checkOut: null });
      if (limit && parse(d) > parse(limit)) return;
      const nights = Math.round((parse(d) - parse(value.checkIn)) / 86_400_000);
      if (nights < minNights) return onChange({ checkIn: value.checkIn, checkOut: addDays(value.checkIn, minNights) });
      return onChange({ checkIn: value.checkIn, checkOut: d });
    }
    if (takenSet.has(d)) return;
    onChange({ checkIn: d, checkOut: null });
  };

  const end = value.checkOut ?? (selectingEnd ? hover : null);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          disabled={parse(first) <= parse(startOfMonth(today))}
          onClick={() => setFirst(addMonths(first, -1))}
          className="flex size-9 items-center justify-center rounded-full text-site-ink hover:bg-site-sea disabled:opacity-30"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setFirst(addMonths(first, 1))}
          className="flex size-9 items-center justify-center rounded-full text-site-ink hover:bg-site-sea"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className={months === 2 ? "grid gap-8 md:grid-cols-2" : ""}>
        {Array.from({ length: months }, (_, mi) => {
          const m = addMonths(first, mi);
          const lead = (weekday(m) + 6) % 7; // Monday first
          const n = daysInMonth(m);
          return (
            <div key={m} className={mi === 1 ? "hidden md:block" : undefined}>
              <p className="mb-2 text-center font-medium text-site-ink">{monthName(m)}</p>
              <div className="grid grid-cols-7 text-center text-xs text-site-muted">
                {WEEK.map((w) => (
                  <span key={w} className="py-1">
                    {w}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7" onMouseLeave={() => setHover(null)}>
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`l${i}`} />
                ))}
                {Array.from({ length: n }, (_, i) => {
                  const d = addDays(m, i);
                  const past = parse(d) < parse(today);
                  const isTaken = takenSet.has(d);
                  const isStart = d === value.checkIn;
                  const isEnd = d === end;
                  const inRange = value.checkIn && end && parse(d) > parse(value.checkIn) && parse(d) < parse(end);
                  // while choosing check-out, the day a booking starts is still a valid check-out
                  const beyond = selectingEnd && limit ? parse(d) > parse(limit) : false;
                  const validEnd = selectingEnd && value.checkIn && parse(d) > parse(value.checkIn) && !beyond;
                  const disabled = past || (isTaken && !validEnd) || beyond;
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={disabled}
                      onClick={() => click(d)}
                      onMouseEnter={() => setHover(d)}
                      aria-label={`${d}${isTaken ? ", booked" : ""}`}
                      aria-pressed={isStart || isEnd}
                      className={[
                        "tnum relative h-10 text-sm transition-colors",
                        inRange ? "bg-site-sea" : "",
                        isStart ? "rounded-l-full bg-site-pine font-semibold text-white" : "",
                        isEnd ? "rounded-r-full bg-site-pine font-semibold text-white" : "",
                        !isStart && !isEnd && !disabled ? "rounded-full text-site-ink hover:bg-site-sea" : "",
                        disabled ? "cursor-default text-site-muted/40" : "",
                        isTaken && !isStart && !isEnd ? "line-through decoration-site-muted/60" : "",
                      ].join(" ")}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

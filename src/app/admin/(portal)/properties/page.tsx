"use client";

import { BedDouble, Building2, MapPin, Pencil, Plus, Users } from "lucide-react";
import { useState } from "react";
import { PropertyForm } from "@/components/forms";
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { addMonths, startOfMonth, today } from "@/lib/dates";
import { bookingsOnDay, lowStock, periodStats } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import type { Property } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

function PropertiesPage() {
  const { data, money, setPropertyFilter } = useStore();
  const [editing, setEditing] = useState<Property | null | undefined>(undefined);
  const t = today();
  const ytdStart = `${t.slice(0, 4)}-01-01`;
  const mStart = startOfMonth(t);

  return (
    <>
      <PageHeader
        title="Properties"
        subtitle={`${data.properties.length} homes in your portfolio`}
        actions={
          <Button onClick={() => setEditing(null)}>
            <Plus className="size-4" /> Add property
          </Button>
        }
      />

      {data.properties.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 className="size-6" />}
            title="No properties yet"
            body="Add each home you rent out. Everything else – bookings, stock and bills – hangs off a property."
            action={<Button onClick={() => setEditing(null)}>Add property</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.properties.map((p) => {
            const ytd = periodStats([p], data.bookings, data.expenses, ytdStart, addMonths(mStart, 1));
            const month = periodStats([p], data.bookings, data.expenses, mStart, addMonths(mStart, 1));
            const now = bookingsOnDay(data.bookings.filter((b) => b.propertyId === p.id), t);
            const guest = now.inHouse[0];
            const lows = lowStock(data.inventory.filter((i) => i.propertyId === p.id)).length;
            return (
              <article key={p.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
                <div className="h-1.5" style={{ background: p.color }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-xl font-semibold">{p.name}</h2>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-stone-500">
                        <MapPin className="size-3.5 shrink-0" /> {p.address}
                        {p.city ? `, ${p.city}` : ""}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                      <Pencil className="size-3.5" /> Edit
                    </Button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-stone-600">
                    <Badge>{p.type}</Badge>
                    <span className="inline-flex items-center gap-1">
                      <BedDouble className="size-3.5" /> {p.bedrooms} bd · {p.bathrooms} ba
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" /> up to {p.maxGuests}
                    </span>
                    {p.status === "inactive" && <Badge tone="red">Inactive</Badge>}
                    {p.listed && p.status === "active" ? (
                      <a href={`/stays/${p.slug}`} target="_blank" className="inline-flex">
                        <Badge tone="blue">On website</Badge>
                      </a>
                    ) : (
                      <Badge>Hidden from website</Badge>
                    )}
                  </div>

                  <div className="mt-4 rounded-lg bg-stone-50 p-3 text-sm">
                    {guest ? (
                      <p>
                        <span className="text-stone-500">Now: </span>
                        <b>{guest.guestName}</b> until {guest.checkOut.slice(8)}/{guest.checkOut.slice(5, 7)}
                      </p>
                    ) : (
                      <p className="text-stone-500">Vacant tonight</p>
                    )}
                    {now.arrivals.length > 0 && <p className="mt-1 text-brand-700">Check-in today: {now.arrivals[0].guestName}</p>}
                    {now.departures.length > 0 && <p className="mt-1 text-clay-600">Check-out today: {now.departures[0].guestName}</p>}
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs text-stone-500">
                      <span>Occupancy this month</span>
                      <span className="tnum">{Math.round(month.occupancy * 100)}%</span>
                    </div>
                    <ProgressBar value={month.occupancy} />
                  </div>

                  <dl className="tnum mt-4 grid grid-cols-3 gap-2 border-t border-stone-100 pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-stone-500">Revenue YTD</dt>
                      <dd className="font-semibold">{money(ytd.revenue, { compact: true })}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">Net YTD</dt>
                      <dd className={ytd.profit >= 0 ? "font-semibold text-brand-700" : "font-semibold text-red-600"}>
                        {money(ytd.profit, { compact: true })}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">Base rate</dt>
                      <dd className="font-semibold">{money(p.nightlyRate, { compact: true })}</dd>
                    </div>
                  </dl>

                  {(lows > 0 || p.notes) && (
                    <div className="mt-3 space-y-1 text-xs text-stone-500">
                      {lows > 0 && <p className="text-amber-700">{lows} inventory item{lows > 1 ? "s" : ""} need restocking</p>}
                      {p.notes && <p className="line-clamp-2">{p.notes}</p>}
                    </div>
                  )}

                  <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={() => setPropertyFilter(p.id)}>
                    Focus portal on this property
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing !== undefined && <PropertyForm initial={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

export default portalPage(PropertiesPage);

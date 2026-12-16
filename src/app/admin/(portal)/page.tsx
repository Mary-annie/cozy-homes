"use client";

import {
  BedDouble,
  LogIn,
  LogOut,
  Package,
  Percent,
  Plus,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { GroupedBarChart, Legend, SERIES } from "@/components/charts";
import { BookingForm } from "@/components/forms";
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, PropertyDot, StatCard } from "@/components/ui";
import { addDays, addMonths, diffDays, monthLabel, shortDate, startOfMonth, today } from "@/lib/dates";
import { bookingStatusMeta, expenseStatusMeta } from "@/lib/labels";
import {
  bookingBalance,
  bookingsOnDay,
  expenseStatus,
  lowStock,
  monthlySeries,
  periodStats,
  upcomingMovements,
} from "@/lib/metrics";
import { useStore } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

function DashboardPage() {
  const { data, scoped, scopedProperties, money, propertyById } = useStore();
  const [editing, setEditing] = useState<Partial<Booking> | null | undefined>(undefined);
  const t = today();
  const bookings = scoped("bookings");
  const expenses = scoped("expenses");
  const inventory = scoped("inventory");

  const monthStart = startOfMonth(t);
  const monthEnd = addMonths(monthStart, 1);
  const stats = periodStats(scopedProperties, bookings, expenses, monthStart, monthEnd);
  const prev = periodStats(scopedProperties, bookings, expenses, addMonths(monthStart, -1), monthStart);
  const series = monthlySeries(scopedProperties, bookings, expenses, 6, t);
  const todayMoves = bookingsOnDay(bookings, t);
  const upcoming = upcomingMovements(bookings, addDays(t, 1), 7).slice(0, 8);
  const lows = lowStock(inventory);
  const billsAttention = expenses
    .filter((e) => {
      const s = expenseStatus(e, t);
      return s === "overdue" || s === "due-soon";
    })
    .sort((a, b) => diffDays(b.dueDate, a.dueDate));
  const outstanding = bookings
    .filter((b) => b.status !== "cancelled" && bookingBalance(b) > 0 && diffDays(t, b.checkIn) <= 14)
    .sort((a, b) => diffDays(b.checkIn, a.checkIn));

  const delta = (cur: number, before: number) => {
    if (!before) return null;
    const d = (cur - before) / Math.abs(before);
    return `${d >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(d * 100))}% vs last month`;
  };

  if (!data.properties.length) {
    return (
      <>
        <PageHeader title="Welcome" />
        <Card>
          <EmptyState
            icon={<BedDouble className="size-6" />}
            title="No properties yet"
            body="Add your first rental property to start tracking bookings, inventory, bills and revenue."
            action={
              <Link href="/admin/properties">
                <Button>
                  <Plus className="size-4" /> Add property
                </Button>
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`${monthLabel(t, "long")} at a glance · ${scopedProperties.length === data.properties.length ? "all properties" : scopedProperties[0]?.name}`}
        actions={
          <Button onClick={() => setEditing({ checkIn: t })}>
            <Plus className="size-4" /> New booking
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue this month"
          value={money(stats.revenue)}
          hint={delta(stats.revenue, prev.revenue) ?? "Net of platform fees"}
          icon={<Wallet className="size-4" />}
          tone="good"
        />
        <StatCard
          label="Expenses this month"
          value={money(stats.expenses)}
          hint={`${expenses.filter((e) => expenseStatus(e, t) === "overdue").length} overdue bills`}
          icon={<Receipt className="size-4" />}
          tone="brand"
        />
        <StatCard
          label="Net profit"
          value={money(stats.profit)}
          hint={delta(stats.profit, prev.profit) ?? "Revenue − expenses"}
          icon={<TrendingUp className="size-4" />}
          tone={stats.profit >= 0 ? "good" : "bad"}
        />
        <StatCard
          label="Occupancy"
          value={`${Math.round(stats.occupancy * 100)}%`}
          hint={`${stats.bookedNights} of ${stats.availableNights} nights · ADR ${money(stats.adr, { compact: true })}`}
          icon={<Percent className="size-4" />}
        />
      </div>

      {/* Today */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Today's schedule"
          action={
            <Link href="/admin/calendar" className="text-xs font-medium text-brand-700 hover:underline">
              Open calendar →
            </Link>
          }
        >
          <div className="grid gap-4 md:grid-cols-3">
            <MovementColumn
              title="Check-ins"
              icon={<LogIn className="size-4 text-brand-600" />}
              items={todayMoves.arrivals}
              time={(b) => b.checkInTime}
              onOpen={setEditing}
            />
            <MovementColumn
              title="Check-outs"
              icon={<LogOut className="size-4 text-clay-600" />}
              items={todayMoves.departures}
              time={(b) => b.checkOutTime}
              onOpen={setEditing}
            />
            <MovementColumn
              title="Staying tonight"
              icon={<BedDouble className="size-4 text-stone-500" />}
              items={todayMoves.inHouse.filter((b) => b.checkIn !== t)}
              time={(b) => `until ${shortDate(b.checkOut)}`}
              onOpen={setEditing}
            />
          </div>
        </Card>

        <Card title="Next 7 days">
          {upcoming.length ? (
            <ul className="-my-1 divide-y divide-stone-100">
              {upcoming.map((ev) => {
                const p = propertyById(ev.booking.propertyId);
                return (
                  <li key={ev.type + ev.booking.id}>
                    <button
                      onClick={() => setEditing(ev.booking)}
                      className="flex w-full items-center gap-3 py-2 text-left hover:bg-stone-50"
                    >
                      <div className="w-12 shrink-0 text-center">
                        <p className="text-[10px] tracking-wide text-stone-400 uppercase">
                          {new Date(ev.date + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                        </p>
                        <p className="tnum text-sm font-semibold">{ev.date.slice(8)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{ev.booking.guestName}</p>
                        <p className="flex items-center gap-1.5 truncate text-xs text-stone-500">
                          {p && <PropertyDot color={p.color} className="size-2" />}
                          {p?.name}
                        </p>
                      </div>
                      <Badge tone={ev.type === "in" ? "green" : "amber"}>{ev.type === "in" ? "In" : "Out"}</Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-stone-500">No movements in the next week.</p>
          )}
        </Card>
      </div>

      {/* Revenue chart + per-property */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Revenue vs expenses · last 6 months"
          action={<Legend items={[{ label: "Revenue", color: SERIES.revenue }, { label: "Expenses", color: SERIES.expenses }]} />}
        >
          <GroupedBarChart
            labels={series.map((s) => monthLabel(s.start))}
            series={[
              { name: "Revenue", color: SERIES.revenue, values: series.map((s) => s.revenue) },
              { name: "Expenses", color: SERIES.expenses, values: series.map((s) => s.expenses) },
            ]}
            format={(n) => money(n)}
            formatAxis={(n) => money(n, { compact: true })}
          />
        </Card>

        <Card title="Properties this month">
          <ul className="space-y-4">
            {scopedProperties.map((p) => {
              const s = periodStats([p], bookings, expenses, monthStart, monthEnd);
              const occupied = bookingsOnDay(bookings.filter((b) => b.propertyId === p.id), t).inHouse.length > 0;
              return (
                <li key={p.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                      <PropertyDot color={p.color} />
                      <span className="truncate">{p.name}</span>
                    </span>
                    {p.status === "inactive" ? (
                      <Badge>Inactive</Badge>
                    ) : (
                      <Badge tone={occupied ? "green" : "gray"}>{occupied ? "Occupied" : "Vacant"}</Badge>
                    )}
                  </div>
                  <ProgressBar value={s.occupancy} />
                  <div className="tnum mt-1 flex justify-between text-xs text-stone-500">
                    <span>{Math.round(s.occupancy * 100)}% occupied</span>
                    <span>
                      {money(s.revenue, { compact: true })} rev · {money(s.profit, { compact: true })} net
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Attention */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card
          title="Bills needing attention"
          action={
            <Link href="/admin/expenses" className="text-xs font-medium text-brand-700 hover:underline">
              All bills →
            </Link>
          }
        >
          {billsAttention.length ? (
            <ul className="space-y-2.5">
              {billsAttention.slice(0, 6).map((e) => {
                const st = expenseStatusMeta[expenseStatus(e, t)];
                return (
                  <li key={e.id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{e.category} · {e.provider}</p>
                      <p className="text-xs text-stone-500">
                        {propertyById(e.propertyId)?.name} · due {shortDate(e.dueDate)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tnum font-medium">{money(e.amount)}</p>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-center text-sm text-stone-500">All bills are up to date.</p>
          )}
        </Card>

        <Card
          title="Low stock & replacements"
          action={
            <Link href="/admin/inventory" className="text-xs font-medium text-brand-700 hover:underline">
              Inventory →
            </Link>
          }
        >
          {lows.length ? (
            <ul className="space-y-2.5">
              {lows.slice(0, 6).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{i.name}</p>
                    <p className="truncate text-xs text-stone-500">{propertyById(i.propertyId)?.name}</p>
                  </div>
                  {i.condition === "replace" ? (
                    <Badge tone="red">Replace</Badge>
                  ) : (
                    <Badge tone="amber">
                      {i.quantity}/{i.minQuantity} {i.unit}
                    </Badge>
                  )}
                </li>
              ))}
              {lows.length > 6 && <li className="text-xs text-stone-500">+{lows.length - 6} more</li>}
            </ul>
          ) : (
            <EmptyState icon={<Package className="size-5" />} title="Stock levels look good" />
          )}
        </Card>

        <Card title="Payments to collect">
          {outstanding.length ? (
            <ul className="space-y-2.5">
              {outstanding.slice(0, 6).map((b) => (
                <li key={b.id}>
                  <button onClick={() => setEditing(b)} className="flex w-full items-center justify-between gap-3 text-left text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.guestName}</p>
                      <p className="text-xs text-stone-500">
                        Arrives {shortDate(b.checkIn)} · <span>{bookingStatusMeta[b.status].label}</span>
                      </p>
                    </div>
                    <p className="tnum shrink-0 font-medium text-clay-600">{money(bookingBalance(b))}</p>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-sm text-stone-500">No outstanding balances for upcoming stays.</p>
          )}
        </Card>
      </div>

      {editing !== undefined && <BookingForm initial={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

function MovementColumn({
  title,
  icon,
  items,
  time,
  onOpen,
}: {
  title: string;
  icon: React.ReactNode;
  items: Booking[];
  time: (b: Booking) => string;
  onOpen: (b: Booking) => void;
}) {
  const { propertyById } = useStore();
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">
        {icon} {title} <span className="tnum text-stone-400">{items.length}</span>
      </p>
      {items.length ? (
        <ul className="space-y-2">
          {items.map((b) => {
            const p = propertyById(b.propertyId);
            return (
              <li key={b.id}>
                <button
                  onClick={() => onOpen(b)}
                  className="w-full rounded-lg border border-stone-200 p-2.5 text-left transition hover:border-stone-300 hover:bg-stone-50"
                  style={{ borderLeft: `3px solid ${p?.color ?? "#a8a29e"}` }}
                >
                  <p className="truncate text-sm font-medium">{b.guestName}</p>
                  <p className="truncate text-xs text-stone-500">
                    {p?.name} · {time(b)}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-stone-200 p-3 text-center text-xs text-stone-400">None</p>
      )}
    </div>
  );
}

export default portalPage(DashboardPage);

"use client";

import { ClipboardList, Download, LogIn, LogOut, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { BookingForm } from "@/components/forms";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  PropertyDot,
  Segmented,
  Select,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { parse, prettyDate, today } from "@/lib/dates";
import { bookingStatusMeta, downloadFile, toCsv } from "@/lib/labels";
import { bookingBalance, bookingGross, bookingNet, nights, sum } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import { BOOKING_CHANNELS, BOOKING_STATUSES, type Booking } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

type Scope = "upcoming" | "current" | "past" | "all";

function BookingsPage() {
  const { scoped, propertyById, money, upsert } = useStore();
  const t = today();
  const [scope, setScope] = useState<Scope>("upcoming");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [channel, setChannel] = useState("all");
  const [editing, setEditing] = useState<Partial<Booking> | null | undefined>(undefined);

  const all = scoped("bookings");
  const rows = useMemo(() => {
    const now = parse(t);
    return all
      .filter((b) => {
        if (scope === "upcoming" && parse(b.checkIn) <= now) return false;
        if (scope === "current" && !(parse(b.checkIn) <= now && parse(b.checkOut) >= now)) return false;
        if (scope === "past" && parse(b.checkOut) >= now) return false;
        if (status !== "all" && b.status !== status) return false;
        if (channel !== "all" && b.channel !== channel) return false;
        if (q) {
          const s = `${b.guestName} ${b.guestPhone ?? ""} ${b.guestEmail ?? ""} ${b.notes ?? ""} ${b.reference ?? ""}`.toLowerCase();
          if (!s.includes(q.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) =>
        scope === "past" || scope === "all"
          ? parse(b.checkIn) - parse(a.checkIn)
          : parse(a.checkIn) - parse(b.checkIn),
      );
  }, [all, scope, status, channel, q, t]);

  const activeRows = rows.filter((b) => b.status !== "cancelled");

  const exportCsv = () => {
    const csv = toCsv([
      ["Guest", "Phone", "Email", "Property", "Channel", "Check-in", "Check-out", "Nights", "Guests", "Status", "Total", "Platform fee", "Payout", "Paid", "Balance"],
      ...rows.map((b) => [
        b.guestName,
        b.guestPhone,
        b.guestEmail,
        propertyById(b.propertyId)?.name,
        b.channel,
        b.checkIn,
        b.checkOut,
        nights(b),
        b.guests,
        b.status,
        bookingGross(b),
        b.platformFee,
        bookingNet(b),
        b.amountPaid,
        bookingBalance(b),
      ]),
    ]);
    downloadFile(`bookings-${t}.csv`, csv);
  };

  return (
    <>
      <PageHeader
        title="Bookings"
        subtitle="Every reservation, payment and guest in one list"
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv}>
              <Download className="size-4" /> Export CSV
            </Button>
            <Button onClick={() => setEditing(null)}>
              <Plus className="size-4" /> New booking
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { value: "upcoming", label: "Upcoming" },
            { value: "current", label: "In-house" },
            { value: "past", label: "Past" },
            { value: "all", label: "All" },
          ]}
        />
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guest, phone, reference…" className="pl-9" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Status">
          <option value="all">All statuses</option>
          {BOOKING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {bookingStatusMeta[s].label}
            </option>
          ))}
        </Select>
        <Select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-auto" aria-label="Channel">
          <option value="all">All channels</option>
          {BOOKING_CHANNELS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>

      <Card padded={false}>
        {rows.length ? (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Guest</Th>
                  <Th>Property</Th>
                  <Th>Stay</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Total</Th>
                  <Th className="text-right">Balance</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const p = propertyById(b.propertyId);
                  const bal = bookingBalance(b);
                  const canCheckIn = (b.status === "confirmed" || b.status === "pending") && parse(b.checkIn) <= parse(t);
                  const canCheckOut = b.status === "checked-in";
                  return (
                    <tr key={b.id} className="cursor-pointer hover:bg-stone-50" onClick={() => setEditing(b)}>
                      <Td>
                        <p className="font-medium">{b.guestName}</p>
                        <p className="text-xs text-stone-500">
                          {b.reference ? <span className="font-medium text-brand-700">{b.reference}</span> : b.channel} · {b.guests} guest
                          {b.guests > 1 ? "s" : ""}
                        </p>
                      </Td>
                      <Td>
                        <span className="inline-flex items-center gap-2">
                          {p && <PropertyDot color={p.color} />}
                          {p?.name}
                        </span>
                      </Td>
                      <Td className="tnum whitespace-nowrap">
                        {prettyDate(b.checkIn)} → {prettyDate(b.checkOut)}
                        <p className="text-xs text-stone-500">{nights(b)} nights</p>
                      </Td>
                      <Td>
                        <Badge tone={bookingStatusMeta[b.status].tone}>{bookingStatusMeta[b.status].label}</Badge>
                      </Td>
                      <Td className="tnum text-right">{money(bookingGross(b))}</Td>
                      <Td className="tnum text-right">
                        {b.payment && b.payment.status === "pending" && b.status !== "cancelled" ? (
                          b.payment.provider === "manual" ? (
                            b.payment.reportedAt ? (
                              <Badge tone="red">Check payment</Badge>
                            ) : (
                              <Badge tone="amber">Awaiting Lipa / bank</Badge>
                            )
                          ) : (
                            <Badge tone="amber">Awaiting card</Badge>
                          )
                        ) : b.status === "cancelled" ? (
                          <span className="text-stone-400">—</span>
                        ) : bal > 0 ? (
                          <span className="font-medium text-clay-600">{money(bal)}</span>
                        ) : (
                          <span className="text-brand-700">Paid</span>
                        )}
                      </Td>
                      <Td className="text-right">
                        {canCheckIn && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              upsert("bookings", { ...b, status: "checked-in" });
                            }}
                          >
                            <LogIn className="size-3.5" /> Check in
                          </Button>
                        )}
                        {canCheckOut && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              upsert("bookings", { ...b, status: "checked-out" });
                            }}
                          >
                            <LogOut className="size-3.5" /> Check out
                          </Button>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <div className="tnum flex flex-wrap justify-end gap-x-6 gap-y-1 px-4 py-3 text-sm text-stone-600">
              <span>{rows.length} bookings</span>
              <span>
                Total <b className="text-stone-900">{money(sum(activeRows.map(bookingGross)))}</b>
              </span>
              <span>
                Outstanding <b className="text-clay-600">{money(sum(activeRows.map(bookingBalance)))}</b>
              </span>
            </div>
          </>
        ) : (
          <EmptyState
            icon={<ClipboardList className="size-6" />}
            title="No bookings match"
            body="Try a different filter, or add a new booking."
            action={<Button onClick={() => setEditing(null)}>New booking</Button>}
          />
        )}
      </Card>

      {editing !== undefined && <BookingForm initial={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

export default portalPage(BookingsPage);

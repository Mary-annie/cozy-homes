"use client";

import {
  Ban,
  Banknote,
  Clock,
  CreditCard,
  Globe,
  Bell,
  CalendarClock,
  CalendarPlus,
  Check,
  ExternalLink,
  LogIn,
  LogOut,
  MessageSquare,
  Package,
  Receipt,
  Star,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { addDays, prettyDate } from "@/lib/dates";
import { matchBooking, matchProperty, useNotifications, type AppNotification } from "@/lib/notifications";
import { useStore } from "@/lib/store";
import type { Booking, Expense, ExpenseCategory } from "@/lib/types";
import { BookingForm, ExpenseForm } from "./forms";
import { Badge, Button, PropertyDot, cn, type BadgeTone } from "./ui";

/* ------------------------------------------------------------------ */
export const kindMeta: Record<AppNotification["kind"], { icon: typeof Bell; label: string; tone: BadgeTone }> = {
  "booking-new": { icon: CalendarPlus, label: "New booking", tone: "green" },
  "booking-request": { icon: CalendarPlus, label: "Request", tone: "amber" },
  "booking-changed": { icon: CalendarClock, label: "Changed", tone: "blue" },
  "booking-cancelled": { icon: Ban, label: "Cancelled", tone: "red" },
  "guest-message": { icon: MessageSquare, label: "Message", tone: "violet" },
  review: { icon: Star, label: "Review", tone: "gray" },
  payout: { icon: Banknote, label: "Payout", tone: "green" },
  bill: { icon: Receipt, label: "Bill", tone: "amber" },
  other: { icon: Bell, label: "Email", tone: "gray" },
  "arrival-today": { icon: LogIn, label: "Check-in", tone: "green" },
  "departure-today": { icon: LogOut, label: "Check-out", tone: "amber" },
  "arrival-tomorrow": { icon: LogIn, label: "Tomorrow", tone: "blue" },
  "bill-overdue": { icon: TriangleAlert, label: "Overdue", tone: "red" },
  "bill-due": { icon: Receipt, label: "Due soon", tone: "amber" },
  "low-stock": { icon: Package, label: "Stock", tone: "amber" },
  "balance-due": { icon: Wallet, label: "Payment", tone: "red" },
  "website-booking-paid": { icon: Globe, label: "Website booking", tone: "green" },
  "website-booking-started": { icon: Globe, label: "Checkout", tone: "gray" },
  "website-booking-requested": { icon: Clock, label: "Awaiting payment", tone: "blue" },
  "website-payment-reported": { icon: Banknote, label: "Check payment", tone: "red" },
  "website-payment-failed": { icon: CreditCard, label: "Card failed", tone: "amber" },
  "website-hold-expired": { icon: Clock, label: "Not paid", tone: "gray" },
  "website-feedback": { icon: Star, label: "Guest feedback", tone: "green" },
};

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function guessCategory(text: string): ExpenseCategory {
  const t = text.toLowerCase();
  if (/tanesco|luku|electric|umeme|power/.test(t)) return "Electricity";
  if (/water|dawasa|ruwasa|maji|duwasa|auwsa/.test(t)) return "Water";
  if (/internet|fibre|fiber|wifi|isp|broadband|airtel|vodacom|tigo|yas|halotel|ttcl|zuku/.test(t)) return "Internet";
  if (/gas|lpg/.test(t)) return "Gas";
  if (/clean/.test(t)) return "Cleaning";
  if (/laundry/.test(t)) return "Laundry";
  if (/insur/.test(t)) return "Insurance";
  if (/security|guard/.test(t)) return "Security";
  if (/tax|council|tra\b/.test(t)) return "Property Tax";
  return "Other";
}

/* ------------------------------------------------------------------ */
/* One notification                                                    */
/* ------------------------------------------------------------------ */
export function NotificationRow({ n, compact = false }: { n: AppNotification; compact?: boolean }) {
  const { data, upsert, propertyById, propertyFilter } = useStore();
  const { isRead, isDone, markRead, markDone, usingSamples } = useNotifications();
  const [open, setOpen] = useState(false);
  const [booking, setBooking] = useState<Partial<Booking> | undefined>(undefined);
  const [bill, setBill] = useState<Partial<Expense> | undefined>(undefined);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const meta = kindMeta[n.kind];
  const Icon = meta.icon;
  const unread = !isRead(n.id) && !isDone(n.id);
  const done = isDone(n.id);
  const e = n.email;
  const prop = n.propertyId ? propertyById(n.propertyId) : undefined;
  const match = e ? matchBooking(data, e) : undefined;
  const defaultPropertyId =
    (e && matchProperty(data, e)) ?? (propertyFilter !== "all" ? propertyFilter : data.properties[0]?.id);

  const newBookingFromEmail = (): Partial<Booking> => {
    if (!e) return {};
    const p = data.properties.find((x) => x.id === defaultPropertyId);
    const checkIn = e.checkIn ?? addDays(new Date().toISOString().slice(0, 10), 1);
    const sameCurrency = e.currency && e.currency === data.settings.currency;
    const notes = [
      e.confirmation ? `Ref: ${e.confirmation}` : "",
      e.amount ? `Email total: ${e.currency ?? ""} ${e.amount.toLocaleString()}` : "",
      `From ${e.channel ?? e.sender} email ${prettyDate(e.date.slice(0, 10))}`,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      propertyId: p?.id,
      guestName: e.guestName ?? "",
      checkIn,
      checkOut: e.checkOut ?? addDays(checkIn, 1),
      guests: e.guests ?? 2,
      channel: e.channel ?? "Direct",
      status: e.kind === "booking-request" ? "pending" : "confirmed",
      nightlyRate: p?.nightlyRate,
      cleaningFee: p?.cleaningFee,
      amountPaid: sameCurrency && e.channel === "Airbnb" ? e.amount : 0,
      notes,
    };
  };

  const actions: React.ReactNode[] = [];
  if (e && !done) {
    if (e.kind === "booking-new" || e.kind === "booking-request") {
      if (match) actions.push(<Badge key="in" tone="green">Already in portal</Badge>);
      else
        actions.push(
          <Button key="create" size="sm" onClick={() => setBooking(newBookingFromEmail())}>
            <CalendarPlus className="size-3.5" /> Create booking
          </Button>,
        );
    }
    if (e.kind === "booking-cancelled") {
      if (match && match.status !== "cancelled")
        actions.push(
          confirmCancel ? (
            <span key="cc" className="inline-flex items-center gap-1.5 text-xs">
              Cancel {match.guestName}&apos;s booking?
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  upsert("bookings", { ...match, status: "cancelled" });
                  markDone(n.id);
                }}
              >
                Yes
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>
                No
              </Button>
            </span>
          ) : (
            <Button key="cancel" size="sm" variant="secondary" onClick={() => setConfirmCancel(true)}>
              <Ban className="size-3.5" /> Cancel in portal
            </Button>
          ),
        );
      else if (match) actions.push(<Badge key="ac">Already cancelled</Badge>);
      else actions.push(<span key="nm" className="text-xs text-stone-500">No matching booking in the portal</span>);
    }
    if (e.kind === "booking-changed") {
      if (match && e.checkIn && e.checkOut && (match.checkIn !== e.checkIn || match.checkOut !== e.checkOut))
        actions.push(
          <Button key="upd" size="sm" onClick={() => setBooking({ ...match, checkIn: e.checkIn!, checkOut: e.checkOut! })}>
            <CalendarClock className="size-3.5" /> Update dates
          </Button>,
        );
      else if (!match)
        actions.push(
          <Button key="create" size="sm" variant="secondary" onClick={() => setBooking(newBookingFromEmail())}>
            <CalendarPlus className="size-3.5" /> Add as booking
          </Button>,
        );
    }
    if (match && e.kind !== "booking-new" && e.kind !== "booking-request")
      actions.push(
        <Button key="open" size="sm" variant="ghost" onClick={() => setBooking(match)}>
          Open booking
        </Button>,
      );
    if (e.kind === "bill")
      actions.push(
        <Button
          key="bill"
          size="sm"
          onClick={() =>
            setBill({
              kind: "bill",
              propertyId: defaultPropertyId,
              provider: e.provider ?? e.sender,
              category: guessCategory(`${e.sender} ${e.body} ${e.excerpt}`),
              amount: e.currency === data.settings.currency ? (e.amount ?? 0) : 0,
              dueDate: e.checkIn ?? e.date.slice(0, 10),
              description: e.body,
              recurrence: "monthly",
            })
          }
        >
          <Receipt className="size-3.5" /> Add bill
        </Button>,
      );
  }
  if (e && !usingSamples)
    actions.push(
      <a
        key="gm"
        href={e.link}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"
      >
        <ExternalLink className="size-3.5" /> Open in Gmail
      </a>,
    );
  const siteBooking = n.source === "website" && n.bookingId ? data.bookings.find((b) => b.id === n.bookingId) : undefined;
  if (siteBooking)
    actions.push(
      <Button key="ob" size="sm" variant={n.kind === "website-booking-paid" ? "primary" : "secondary"} onClick={() => { markRead(n.id); setBooking(siteBooking); }}>
        Open booking
      </Button>,
    );
  if (siteBooking?.guestPhone && n.kind !== "website-booking-paid")
    actions.push(
      <a
        key="call"
        href={`https://wa.me/${siteBooking.guestPhone.replace(/[^\d]/g, "")}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-200/60"
      >
        WhatsApp guest
      </a>,
    );
  if (!e && !siteBooking && n.href)
    actions.push(
      <Link
        key="view"
        href={n.href}
        onClick={() => markRead(n.id)}
        className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
      >
        View →
      </Link>,
    );
  if (!done)
    actions.push(
      <Button key="done" size="sm" variant="ghost" onClick={() => markDone(n.id)}>
        <Check className="size-3.5" /> Done
      </Button>,
    );

  return (
    <li className={cn("group relative flex gap-3 px-4 py-3.5", unread && "bg-brand-50/40", done && "opacity-60")}>
      {unread && <span className="absolute top-5 left-1.5 size-1.5 rounded-full bg-clay-500" aria-label="Unread" />}
      <div
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
          n.severity === "urgent" ? "bg-red-50 text-red-600" : n.severity === "warning" ? "bg-clay-50 text-clay-600" : "bg-stone-100 text-stone-500",
        )}
      >
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <button
          className="block w-full text-left"
          onClick={() => {
            markRead(n.id);
            if (e) setOpen((o) => !o);
          }}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge tone={meta.tone}>{meta.label}</Badge>
            {n.source !== "system" && (
              <span className="text-[11px] font-medium tracking-wide text-stone-400 uppercase">{n.source === "gmail" ? "Gmail" : "Website"}</span>
            )}
            {prop && (
              <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                <PropertyDot color={prop.color} className="size-2" /> {prop.name}
              </span>
            )}
            <span className="ml-auto text-xs whitespace-nowrap text-stone-400">{n.source === "system" ? "Today" : timeAgo(n.date)}</span>
          </div>
          <p className={cn("mt-1 text-sm text-stone-900", unread ? "font-semibold" : "font-medium")}>{n.title}</p>
          <p className={cn("text-sm text-stone-500", compact ? "truncate" : "line-clamp-2")}>{n.body}</p>
          {e && !compact && (e.amount || e.guests || e.confirmation) && (
            <p className="tnum mt-1 flex flex-wrap gap-x-3 text-xs text-stone-500">
              {e.amount ? <span>{e.currency} {e.amount.toLocaleString()}</span> : null}
              {e.guests ? <span>{e.guests} guests</span> : null}
              {e.confirmation ? <span>Ref {e.confirmation}</span> : null}
              {e.kind === "bill" && e.checkIn ? <span>Due {prettyDate(e.checkIn)}</span> : null}
            </p>
          )}
        </button>
        {open && e && !compact && (
          <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-stone-50 p-3 font-sans text-xs whitespace-pre-wrap text-stone-600">
            {e.excerpt}
          </pre>
        )}
        {!compact && actions.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>

      {booking && (
        <BookingForm
          initial={booking}
          onClose={() => setBooking(undefined)}
          onSaved={() => markDone(n.id)}
        />
      )}
      {bill && <ExpenseForm initial={bill} onClose={() => setBill(undefined)} onSaved={() => markDone(n.id)} />}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Header bell with dropdown                                           */
/* ------------------------------------------------------------------ */
export function NotificationBell() {
  const { items, unread, isDone } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (ev: MouseEvent) => {
      if (ref.current && !ref.current.contains(ev.target as Node)) setOpen(false);
    };
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const latest = items.filter((n) => !isDone(n.id)).slice(0, 6);

  return (
    <div className="relative" ref={ref}>
      <button
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        onClick={() => setOpen((o) => !o)}
        className="relative flex size-10 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-600 shadow-sm hover:text-stone-900"
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="tnum absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-clay-500 px-1 text-[11px] font-semibold text-white ring-2 ring-stone-100">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(92vw,400px)] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <p className="font-semibold">Notifications</p>
            <span className="text-xs text-stone-500">{unread} unread</span>
          </div>
          {latest.length ? (
            <ul className="max-h-[60vh] divide-y divide-stone-100 overflow-y-auto">
              {latest.map((n) => (
                <NotificationRow key={n.id} n={n} compact />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-stone-500">You&apos;re all caught up.</p>
          )}
          <Link
            href="/admin/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-stone-100 px-4 py-3 text-center text-sm font-medium text-brand-700 hover:bg-stone-50"
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

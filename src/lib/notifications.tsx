"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { addDays, diffDays, prettyDate, today } from "./dates";
import { parseEmail, type EmailKind, type EmailNotification } from "./email-parser";
import { bookingBalance, expenseStatus, isActiveBooking, lowStock } from "./metrics";
import { sampleEmails } from "./sample-emails";
import { useStore } from "./store";
import type { AppData, Booking, ID, SiteEventType } from "./types";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
export type SystemKind =
  | "arrival-today"
  | "departure-today"
  | "arrival-tomorrow"
  | "bill-overdue"
  | "bill-due"
  | "low-stock"
  | "balance-due";

export type Severity = "info" | "warning" | "urgent";

export interface AppNotification {
  id: string;
  source: "gmail" | "system" | "website";
  kind: EmailKind | SystemKind | SiteEventType;
  title: string;
  body: string;
  date: string; // ISO
  severity: Severity;
  href?: string;
  email?: EmailNotification;
  propertyId?: ID;
  bookingId?: ID;
}

export type NotificationGroup = "bookings" | "messages" | "money" | "alerts";
export function groupOf(n: AppNotification): NotificationGroup {
  if (n.source === "system") return "alerts";
  if (n.source === "website") return "bookings";
  if (n.kind === "guest-message" || n.kind === "review") return "messages";
  if (n.kind === "bill" || n.kind === "payout") return "money";
  return "bookings";
}

export interface GmailStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
}

export interface NotificationPrefs {
  autoSync: boolean;
  browserAlerts: boolean;
  days: number;
  billSenders: string; // comma separated extra senders treated as bills
}

const LS = {
  items: "cozy-homes:gmail-items",
  meta: "cozy-homes:gmail-meta",
  read: "cozy-homes:notif-read",
  done: "cozy-homes:notif-done",
  prefs: "cozy-homes:notif-prefs",
};
const SYNC_EVERY_MS = 10 * 60 * 1000;

function readLS<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeLS(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* System alerts derived from portal data                              */
/* ------------------------------------------------------------------ */
export function systemNotifications(data: AppData, scopeIds: Set<ID>): AppNotification[] {
  const t = today();
  const tomorrow = addDays(t, 1);
  const now = new Date().toISOString();
  const name = (id: ID) => data.properties.find((p) => p.id === id)?.name ?? "Property";
  const out: AppNotification[] = [];
  const bookings = data.bookings.filter((b) => scopeIds.has(b.propertyId) && isActiveBooking(b));

  for (const b of bookings) {
    if (b.checkIn === t && b.status !== "checked-in")
      out.push({
        id: `sys-in-${b.id}-${t}`, source: "system", kind: "arrival-today", severity: "warning",
        title: `Check-in today · ${b.guestName}`,
        body: `${name(b.propertyId)} at ${b.checkInTime} · ${b.guests} guest${b.guests > 1 ? "s" : ""}`,
        date: now, href: "/admin/calendar", propertyId: b.propertyId, bookingId: b.id,
      });
    if (b.checkOut === t && b.status !== "checked-out")
      out.push({
        id: `sys-out-${b.id}-${t}`, source: "system", kind: "departure-today", severity: "warning",
        title: `Check-out today · ${b.guestName}`,
        body: `${name(b.propertyId)} by ${b.checkOutTime} — schedule cleaning & inventory check`,
        date: now, href: "/admin/calendar", propertyId: b.propertyId, bookingId: b.id,
      });
    if (b.checkIn === tomorrow)
      out.push({
        id: `sys-tmr-${b.id}-${t}`, source: "system", kind: "arrival-tomorrow", severity: "info",
        title: `Arriving tomorrow · ${b.guestName}`,
        body: `${name(b.propertyId)} · ${b.checkInTime}`,
        date: now, href: "/admin/calendar", propertyId: b.propertyId, bookingId: b.id,
      });
    const bal = bookingBalance(b);
    const until = diffDays(t, b.checkIn);
    if (bal > 0 && until >= 0 && until <= 3)
      out.push({
        id: `sys-bal-${b.id}-${t}`, source: "system", kind: "balance-due", severity: until <= 1 ? "urgent" : "warning",
        title: `Payment outstanding · ${b.guestName}`,
        body: `${name(b.propertyId)} · arrives ${prettyDate(b.checkIn)} · balance not yet received`,
        date: now, href: "/admin/bookings", propertyId: b.propertyId, bookingId: b.id,
      });
  }

  for (const e of data.expenses.filter((x) => scopeIds.has(x.propertyId))) {
    const s = expenseStatus(e, t);
    if (s === "overdue")
      out.push({
        id: `sys-ovd-${e.id}`, source: "system", kind: "bill-overdue", severity: "urgent",
        title: `Overdue · ${e.category} (${e.provider})`,
        body: `${name(e.propertyId)} · was due ${prettyDate(e.dueDate)}`,
        date: now, href: "/admin/expenses", propertyId: e.propertyId,
      });
    else if (s === "due-soon" && diffDays(t, e.dueDate) <= 3)
      out.push({
        id: `sys-due-${e.id}`, source: "system", kind: "bill-due", severity: "warning",
        title: `Due ${diffDays(t, e.dueDate) === 0 ? "today" : `in ${diffDays(t, e.dueDate)} day${diffDays(t, e.dueDate) > 1 ? "s" : ""}`} · ${e.category}`,
        body: `${name(e.propertyId)} · ${e.provider}`,
        date: now, href: "/admin/expenses", propertyId: e.propertyId,
      });
  }

  const lows = lowStock(data.inventory.filter((i) => scopeIds.has(i.propertyId)));
  const byProp = new Map<ID, string[]>();
  for (const i of lows) byProp.set(i.propertyId, [...(byProp.get(i.propertyId) ?? []), i.name]);
  for (const [pid, names] of byProp)
    out.push({
      id: `sys-low-${pid}-${t}`, source: "system", kind: "low-stock", severity: "info",
      title: `Restock needed · ${name(pid)}`,
      body: names.slice(0, 4).join(", ") + (names.length > 4 ? ` +${names.length - 4} more` : ""),
      date: now, href: "/admin/inventory", propertyId: pid,
    });

  return out;
}

/* ------------------------------------------------------------------ */
/* Things that happened on the booking website                         */
/* ------------------------------------------------------------------ */
export function websiteNotifications(data: AppData, scopeIds: Set<ID>): AppNotification[] {
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  return data.events
    .filter((e) => e.type !== "website-booking-started" && e.createdAt >= since)
    // a failed attempt, or "waiting for / check payment", no longer matters once the guest has paid
    .filter(
      (e) =>
        !(
          (e.type === "website-payment-failed" || e.type === "website-booking-requested" || e.type === "website-payment-reported") &&
          data.bookings.find((b) => b.id === e.bookingId)?.payment?.status === "paid"
        ),
    )
    .filter((e) => !e.propertyId || scopeIds.has(e.propertyId))
    .map((e) => {
      const clash =
        (e.type === "website-booking-paid" && (e.title.startsWith("Paid, but") || e.title.startsWith("Payment amount"))) ||
        e.type === "website-payment-reported";
      return {
        id: e.id,
        source: "website" as const,
        kind: e.type,
        title: e.title,
        body: e.body,
        date: e.createdAt,
        severity: (clash ? "urgent" : e.type === "website-booking-paid" ? "warning" : "info") as Severity,
        href: e.type === "website-feedback" ? "/admin/feedback" : "/admin/bookings",
        propertyId: e.propertyId,
        bookingId: e.bookingId,
      };
    });
}

/** New website bookings first, then today's alerts, then older emails and events. */
function orderNotifications(site: AppNotification[], sys: AppNotification[], mail: AppNotification[]) {
  const sevRank: Record<Severity, number> = { urgent: 0, warning: 1, info: 2 };
  const day = new Date(Date.now() - 86_400_000).toISOString();
  return [
    ...site.filter((n) => n.date >= day).sort((a, b) => b.date.localeCompare(a.date)),
    ...sys.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]),
    ...[...site.filter((n) => n.date < day), ...mail].sort((a, b) => b.date.localeCompare(a.date)),
  ];
}

/* ------------------------------------------------------------------ */
/* Matching emails to portal records                                   */
/* ------------------------------------------------------------------ */
export function matchProperty(data: AppData, e: EmailNotification): ID | undefined {
  const hay = `${e.body}\n${e.excerpt}`.toLowerCase();
  return data.properties.find(
    (p) => hay.includes(p.name.toLowerCase()) || (p.address && hay.includes(p.address.toLowerCase())),
  )?.id;
}

export function matchBooking(data: AppData, e: EmailNotification): Booking | undefined {
  const anyDate = e.kind === "booking-changed" || e.kind === "guest-message";
  const g = e.guestName?.trim().toLowerCase();
  if (e.confirmation) {
    const byRef = data.bookings.find((b) => b.notes?.includes(e.confirmation!));
    if (byRef) return byRef;
  }
  if (!g) return undefined;
  return data.bookings.find(
    (b) =>
      b.guestName.trim().toLowerCase() === g &&
      (anyDate ? diffDays(today(), b.checkOut) >= 0 : !e.checkIn || b.checkIn === e.checkIn),
  );
}

function emailSeverity(k: EmailKind): Severity {
  if (k === "booking-cancelled" || k === "booking-request") return "urgent";
  if (k === "booking-new" || k === "booking-changed" || k === "guest-message" || k === "bill") return "warning";
  return "info";
}

function toApp(e: EmailNotification): AppNotification {
  return {
    id: e.id,
    source: "gmail",
    kind: e.kind,
    title: e.title,
    body: e.body,
    date: e.date,
    severity: emailSeverity(e.kind),
    email: e,
  };
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */
interface Ctx {
  items: AppNotification[];
  unread: number;
  isRead: (id: string) => boolean;
  isDone: (id: string) => boolean;
  markRead: (id: string) => void;
  markAllRead: () => void;
  markDone: (id: string) => void;
  gmail: GmailStatus | null;
  syncing: boolean;
  lastSync: string | null;
  lastError: string | null;
  usingSamples: boolean;
  sync: () => Promise<void>;
  loadSamples: () => void;
  clearEmails: () => void;
  disconnect: () => Promise<void>;
  prefs: NotificationPrefs;
  setPrefs: (p: Partial<NotificationPrefs>) => void;
}

const NotifContext = createContext<Ctx | null>(null);

const DEFAULT_PREFS: NotificationPrefs = { autoSync: true, browserAlerts: false, days: 30, billSenders: "" };

const ERRORS: Record<string, string> = {
  "not-configured": "Gmail isn't set up on the server yet — see the setup steps.",
  "not-connected": "Gmail is not connected.",
  "access-revoked": "Gmail access was revoked or expired. Please connect again.",
  "gmail-error": "Couldn't reach Gmail. Try again in a minute.",
};

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { data, ready, scopedProperties } = useStore();
  const [emails, setEmails] = useState<EmailNotification[]>(() => readLS(LS.items, []));
  const [meta, setMeta] = useState<{ lastSync: string | null; samples: boolean }>(() =>
    readLS(LS.meta, { lastSync: null, samples: false }),
  );
  const [read, setRead] = useState<string[]>(() => readLS(LS.read, []));
  const [done, setDone] = useState<string[]>(() => readLS(LS.done, []));
  const [prefs, setPrefsState] = useState<NotificationPrefs>(() => ({ ...DEFAULT_PREFS, ...readLS(LS.prefs, {}) }));
  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const known = useRef(new Set(emails.map((e) => e.id)));

  useEffect(() => writeLS(LS.items, emails), [emails]);
  useEffect(() => writeLS(LS.meta, meta), [meta]);
  useEffect(() => writeLS(LS.read, read.slice(-2000)), [read]);
  useEffect(() => writeLS(LS.done, done.slice(-2000)), [done]);
  useEffect(() => writeLS(LS.prefs, prefs), [prefs]);

  const refreshStatus = useCallback(async () => {
    try {
      const r = await fetch("/api/gmail/status", { cache: "no-store" });
      setGmail((await r.json()) as GmailStatus);
    } catch {
      setGmail({ configured: false, connected: false, email: null });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/gmail/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((s: GmailStatus) => alive && setGmail(s))
      .catch(() => alive && setGmail({ configured: false, connected: false, email: null }));
    return () => {
      alive = false;
    };
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    setLastError(null);
    try {
      const qs = new URLSearchParams({ days: String(prefs.days), senders: prefs.billSenders });
      const r = await fetch(`/api/gmail/messages?${qs}`, { cache: "no-store" });
      const body = await r.json();
      if (!r.ok) {
        setLastError(ERRORS[body.error] ?? "Sync failed.");
        if (r.status === 401) refreshStatus();
        return;
      }
      const incoming = body.items as EmailNotification[];
      const fresh = incoming.filter((e) => !known.current.has(e.id));
      // First sync shouldn't spam: only alert for emails that arrived after a previous sync
      if (meta.lastSync && prefs.browserAlerts && typeof Notification !== "undefined" && Notification.permission === "granted") {
        for (const e of fresh.slice(0, 5)) new Notification(e.title, { body: e.body, tag: e.id });
      }
      incoming.forEach((e) => known.current.add(e.id));
      setEmails((prev) => {
        const keep = meta.samples ? [] : prev.filter((p) => !incoming.some((i) => i.id === p.id));
        return [...incoming, ...keep].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 300);
      });
      setMeta({ lastSync: new Date().toISOString(), samples: false });
    } catch {
      setLastError(ERRORS["gmail-error"]);
    } finally {
      setSyncing(false);
    }
  }, [prefs.days, prefs.billSenders, prefs.browserAlerts, meta.lastSync, meta.samples, refreshStatus]);

  // Auto-sync while the portal is open
  const syncRef = useRef(sync);
  useEffect(() => {
    syncRef.current = sync;
  }, [sync]);
  const connected = gmail?.connected;
  useEffect(() => {
    if (!connected || !prefs.autoSync) return;
    const run = () => {
      if (document.visibilityState === "visible") syncRef.current();
    };
    const first = window.setTimeout(run, 1500);
    const iv = window.setInterval(run, SYNC_EVERY_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(iv);
    };
  }, [connected, prefs.autoSync]);

  const loadSamples = useCallback(() => {
    const items = sampleEmails()
      .map((e) => parseEmail(e, ["tanesco", "fibreisp"]))
      .filter((n) => n.kind !== "other")
      .map((n) => ({ ...n, id: n.id.replace("gmail-", "gmail-sample-") }));
    setEmails(items);
    setMeta({ lastSync: new Date().toISOString(), samples: true });
  }, []);

  const clearEmails = useCallback(() => {
    setEmails([]);
    setMeta({ lastSync: null, samples: false });
  }, []);

  const disconnect = useCallback(async () => {
    await fetch("/api/gmail/disconnect", { method: "POST" }).catch(() => {});
    setEmails([]);
    setMeta({ lastSync: null, samples: false });
    await refreshStatus();
  }, [refreshStatus]);

  const scopeIds = useMemo(() => new Set(scopedProperties.map((p) => p.id)), [scopedProperties]);
  const items = useMemo(() => {
    if (!ready) return [];
    const sys = systemNotifications(data, scopeIds);
    const mail = emails
      .map(toApp)
      .map((n) => ({ ...n, propertyId: n.email ? matchProperty(data, n.email) : undefined }))
      .filter((n) => scopeIds.size === data.properties.length || !n.propertyId || scopeIds.has(n.propertyId));
    const site = websiteNotifications(data, scopeIds);
    return orderNotifications(site, sys, mail);
  }, [ready, data, scopeIds, emails]);

  // Desktop pop-up when a website booking is paid while the portal is open
  const seenEvents = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (!seenEvents.current) {
      seenEvents.current = new Set(data.events.map((e) => e.id));
      return;
    }
    const fresh = data.events.filter((e) => !seenEvents.current!.has(e.id));
    fresh.forEach((e) => seenEvents.current!.add(e.id));
    if (!prefs.browserAlerts || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const e of fresh.filter((x) => x.type === "website-booking-paid").slice(0, 5)) {
      new Notification(e.title, { body: e.body, tag: e.id });
    }
  }, [ready, data.events, prefs.browserAlerts]);

  const readSet = useMemo(() => new Set(read), [read]);
  const doneSet = useMemo(() => new Set(done), [done]);
  const unread = items.filter((n) => !readSet.has(n.id) && !doneSet.has(n.id)).length;

  const value: Ctx = {
    items,
    unread,
    isRead: (id) => readSet.has(id),
    isDone: (id) => doneSet.has(id),
    markRead: (id) => setRead((r) => (r.includes(id) ? r : [...r, id])),
    markAllRead: () => setRead((r) => [...new Set([...r, ...items.map((n) => n.id)])]),
    markDone: (id) => {
      setDone((d) => (d.includes(id) ? d : [...d, id]));
      setRead((r) => (r.includes(id) ? r : [...r, id]));
    },
    gmail,
    syncing,
    lastSync: meta.lastSync,
    lastError,
    usingSamples: meta.samples,
    sync,
    loadSamples,
    clearEmails,
    disconnect,
    prefs,
    setPrefs: (p) => setPrefsState((x) => ({ ...x, ...p })),
  };

  return <NotifContext.Provider value={value}>{children}</NotifContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotifContext);
  if (!ctx) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return ctx;
}

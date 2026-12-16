"use client";

import { BellRing, CheckCheck, CircleAlert, Inbox, Mail, Plug, RefreshCw, Unplug } from "lucide-react";
import { useEffect, useState } from "react";
import { NotificationRow, timeAgo } from "@/components/notifications-ui";
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Segmented, Select } from "@/components/ui";
import { groupOf, useNotifications, type NotificationGroup } from "@/lib/notifications";
import { portalPage } from "@/components/portal-page";

type Filter = "all" | "unread" | NotificationGroup;

const CONNECT_MESSAGES: Record<string, { tone: "green" | "red" | "amber"; text: string }> = {
  connected: { tone: "green", text: "Gmail connected. Pulling your booking and bill emails now…" },
  denied: { tone: "amber", text: "Gmail access wasn't granted. You can try again any time." },
  "invalid-state": { tone: "red", text: "The sign-in link expired. Please click Connect Gmail again." },
  "no-refresh-token": { tone: "red", text: "Google didn't return long-term access. Remove the app at myaccount.google.com/permissions and connect again." },
  "not-configured": { tone: "amber", text: "Gmail isn't set up on the server yet — follow the setup steps below." },
  error: { tone: "red", text: "Something went wrong while connecting to Google. Please try again." },
};

function NotificationsPage() {
  const n = useNotifications();
  const [filter, setFilter] = useState<Filter>("all");
  const [showDone, setShowDone] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");

  // Handle the redirect back from Google (?gmail=connected …) and read browser-notification permission.
  useEffect(() => {
    const id = window.setTimeout(() => {
      setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
      const status = new URLSearchParams(window.location.search).get("gmail");
      if (status) {
        setBanner(status);
        window.history.replaceState(null, "", "/admin/notifications");
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const { sync, gmail } = n;
  useEffect(() => {
    if (banner === "connected" && gmail?.connected) {
      const id = window.setTimeout(() => sync(), 0);
      return () => window.clearTimeout(id);
    }
  }, [banner, gmail?.connected, sync]);

  const counts: Record<Filter, number> = {
    all: 0, unread: 0, bookings: 0, messages: 0, money: 0, alerts: 0,
  };
  for (const x of n.items) {
    if (n.isDone(x.id)) continue;
    counts.all++;
    counts[groupOf(x)]++;
    if (!n.isRead(x.id)) counts.unread++;
  }

  const rows = n.items.filter((x) => {
    if (!showDone && n.isDone(x.id)) return false;
    if (filter === "all") return true;
    if (filter === "unread") return !n.isRead(x.id) && !n.isDone(x.id);
    return groupOf(x) === filter;
  });

  const label = (t: string, c: number) => (
    <span>
      {t}
      {c > 0 && <span className="tnum ml-1 opacity-70">{c}</span>}
    </span>
  );

  const msg = banner ? CONNECT_MESSAGES[banner] : null;

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Website bookings, Gmail booking emails, and alerts from your schedule, bills and stock"
        actions={
          <>
            <Button variant="secondary" onClick={n.markAllRead} disabled={!n.unread}>
              <CheckCheck className="size-4" /> Mark all read
            </Button>
            {n.gmail?.connected && (
              <Button onClick={n.sync} disabled={n.syncing}>
                <RefreshCw className={`size-4 ${n.syncing ? "animate-spin" : ""}`} /> {n.syncing ? "Syncing…" : "Sync Gmail"}
              </Button>
            )}
          </>
        }
      />

      {msg && (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
            msg.tone === "green"
              ? "border-brand-200 bg-brand-50 text-brand-800"
              : msg.tone === "red"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {msg.text}
        </div>
      )}
      {n.lastError && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <CircleAlert className="size-4" /> {n.lastError}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: label("All", counts.all) },
                { value: "unread", label: label("Unread", counts.unread) },
                { value: "bookings", label: label("Bookings", counts.bookings) },
                { value: "messages", label: label("Messages", counts.messages) },
                { value: "money", label: label("Bills & payouts", counts.money) },
                { value: "alerts", label: label("Alerts", counts.alerts) },
              ]}
            />
            <label className="ml-auto flex items-center gap-2 text-xs text-stone-600">
              <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="accent-brand-700" />
              Show done
            </label>
          </div>
          <Card padded={false}>
            {rows.length ? (
              <ul className="divide-y divide-stone-100">
                {rows.map((x) => (
                  <NotificationRow key={x.id} n={x} />
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<Inbox className="size-6" />}
                title="Nothing here"
                body={
                  n.gmail?.connected || n.usingSamples
                    ? "You're all caught up."
                    : "Connect Gmail to see booking, cancellation, guest-message and bill emails here."
                }
              />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <GmailCard />

          <Card title="Alerts on this device">
            {perm === "unsupported" ? (
              <p className="text-sm text-stone-500">This browser doesn&apos;t support desktop notifications.</p>
            ) : (
              <>
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-brand-700"
                    checked={n.prefs.browserAlerts && perm === "granted"}
                    onChange={async (e) => {
                      if (!e.target.checked) return n.setPrefs({ browserAlerts: false });
                      const p = perm === "granted" ? "granted" : await Notification.requestPermission();
                      setPerm(p);
                      n.setPrefs({ browserAlerts: p === "granted" });
                    }}
                  />
                  <span>
                    <span className="font-medium text-stone-800">Pop-up alert for new booking emails</span>
                    <span className="block text-xs text-stone-500">
                      Shows a desktop notification when a new email arrives while the portal is open.
                    </span>
                  </span>
                </label>
                {perm === "denied" && (
                  <p className="mt-2 text-xs text-red-700">Notifications are blocked for this site in your browser settings.</p>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function GmailCard() {
  const n = useNotifications();
  const g = n.gmail;
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Mail className="size-4 text-clay-600" /> Gmail
        </span>
      }
      action={g?.connected ? <Badge tone="green">Connected</Badge> : n.usingSamples ? <Badge tone="amber">Sample data</Badge> : <Badge>Not connected</Badge>}
    >
      {!g ? (
        <p className="text-sm text-stone-500">Checking connection…</p>
      ) : g.connected ? (
        <div className="space-y-4 text-sm">
          <div>
            <p className="font-medium text-stone-800">{g.email || "Google account"}</p>
            <p className="text-xs text-stone-500">
              {n.lastSync ? `Last synced ${timeAgo(n.lastSync)}` : "Not synced yet"} · read-only access
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Look back">
              {(id) => (
                <Select id={id} value={n.prefs.days} onChange={(e) => n.setPrefs({ days: Number(e.target.value) })}>
                  <option value={7}>7 days</option>
                  <option value={14}>14 days</option>
                  <option value={30}>30 days</option>
                  <option value={60}>60 days</option>
                  <option value={90}>90 days</option>
                </Select>
              )}
            </Field>
            <Field label="Auto-sync">
              {(id) => (
                <Select id={id} value={n.prefs.autoSync ? "on" : "off"} onChange={(e) => n.setPrefs({ autoSync: e.target.value === "on" })}>
                  <option value="on">Every 10 min</option>
                  <option value="off">Manual only</option>
                </Select>
              )}
            </Field>
          </div>
          <Field
            label="Extra bill senders"
            hint="Comma-separated addresses or domains, e.g. billing@tanesco.co.tz, dawasa.go.tz"
          >
            {(id) => (
              <Input
                id={id}
                value={n.prefs.billSenders}
                onChange={(e) => n.setPrefs({ billSenders: e.target.value })}
                placeholder="billing@provider.co.tz"
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={n.sync} disabled={n.syncing}>
              <RefreshCw className={`size-3.5 ${n.syncing ? "animate-spin" : ""}`} /> Sync now
            </Button>
            {confirmDisconnect ? (
              <>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    await n.disconnect();
                    setConfirmDisconnect(false);
                  }}
                >
                  Disconnect
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDisconnect(false)}>
                  Keep
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmDisconnect(true)}>
                <Unplug className="size-3.5" /> Disconnect
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-sm text-stone-600">
          <p>
            Pull reservation, cancellation, guest-message, payout and bill emails from Airbnb, Booking.com, VRBO and your utility
            providers into this inbox — with one-click <b>Create booking</b> and <b>Add bill</b>.
          </p>
          {g.configured ? (
            <a
              href="/api/gmail/connect"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-800"
            >
              <Plug className="size-4" /> Connect Gmail
            </a>
          ) : (
            <div className="rounded-lg bg-stone-50 p-3 text-xs leading-relaxed">
              <p className="mb-1 font-medium text-stone-800">One-time setup (about 10 minutes)</p>
              <ol className="list-decimal space-y-1 pl-4">
                <li>In Google Cloud Console, create a project and enable the Gmail API.</li>
                <li>Create an OAuth client (Web application) with redirect URI <code className="break-all">{typeof window !== "undefined" ? window.location.origin : ""}/api/gmail/callback</code>.</li>
                <li>
                  Put <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code> and <code>SESSION_SECRET</code> in <code>.env.local</code>, then restart the app.
                </li>
              </ol>
              <p className="mt-1">Full steps are in the README under “Gmail notifications”.</p>
            </div>
          )}
          <p className="text-xs text-stone-500">Read-only: the portal can never send, delete or change your email.</p>
          <div className="border-t border-stone-100 pt-3">
            {n.usingSamples ? (
              <Button size="sm" variant="ghost" onClick={n.clearEmails}>
                Remove sample emails
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={n.loadSamples}>
                <BellRing className="size-3.5" /> Preview with sample emails
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

export default portalPage(NotificationsPage);

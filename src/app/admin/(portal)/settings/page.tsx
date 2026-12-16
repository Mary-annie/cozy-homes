"use client";

import { Download, ExternalLink, Landmark, LogOut, Plus, RotateCcw, Smartphone, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Textarea, cn } from "@/components/ui";
import { today } from "@/lib/dates";
import { downloadFile } from "@/lib/labels";
import { DATA_VERSION } from "@/lib/seed";
import { newId, useStore } from "@/lib/store";
import type { AppData, ManualPaymentSettings, PaymentAccount, WebsiteSettings } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

interface ServerStatus {
  payment: { provider: "pesapal" | "test" | null; live: boolean; reason?: string };
  pesapalEnv: string;
  pesapal: { keysOk: boolean; keysError?: string; notifyUrl: string; notifyOk: boolean; notifyIssue?: string } | null;
  email: boolean;
  passwordSet: boolean;
  siteUrl: string;
}

const CURRENCIES = [
  ["TZS", "Tanzanian shilling"],
  ["KES", "Kenyan shilling"],
  ["UGX", "Ugandan shilling"],
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["ZAR", "South African rand"],
  ["AED", "UAE dirham"],
];

function SettingsPage() {
  const { data, updateSettings, replaceAll, resetDemo, clearAll, money } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"reset" | "clear" | null>(null);
  const router = useRouter();
  const s = data.settings;
  const w = s.website;
  const setW = (patch: Partial<WebsiteSettings>) => updateSettings({ website: patch });
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [legacy, setLegacy] = useState<AppData | null>(null);

  useEffect(() => {
    fetch("/api/admin/status")
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus)
      .catch(() => {});
    // data saved by the earlier, browser-only version of the portal
    try {
      const raw = window.localStorage.getItem("cozy-homes:data");
      if (raw) {
        const id = window.setTimeout(() => setLegacy(JSON.parse(raw) as AppData), 0);
        return () => window.clearTimeout(id);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const onImport = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as AppData;
      if (!Array.isArray(parsed.properties) || !Array.isArray(parsed.bookings) || !parsed.settings) throw new Error("bad");
      replaceAll({ ...parsed, version: DATA_VERSION, inventory: parsed.inventory ?? [], expenses: parsed.expenses ?? [], events: parsed.events ?? [], feedback: parsed.feedback ?? [] });
      setMsg(`Restored ${parsed.properties.length} properties and ${parsed.bookings.length} bookings.`);
    } catch {
      setMsg("That file isn't a valid Cozy Homes backup.");
    }
  };

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Business details, your booking website, payments and data"
        actions={
          <Button
            variant="secondary"
            onClick={async () => {
              await fetch("/api/admin/logout", { method: "POST" });
              router.replace("/admin/login");
            }}
          >
            <LogOut className="size-4" /> Sign out
          </Button>
        }
      />

      <div className="grid max-w-4xl gap-6">
        {legacy && (
          <Card title="Data from the earlier version">
            <p className="text-sm text-stone-600">
              This browser still holds data from before the portal moved to the server ({legacy.properties?.length ?? 0} properties,{" "}
              {legacy.bookings?.length ?? 0} bookings). Import it to replace what&apos;s on the server, or dismiss it.
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                onClick={() => {
                  replaceAll(legacy);
                  try {
                    window.localStorage.removeItem("cozy-homes:data");
                  } catch {}
                  setLegacy(null);
                  setMsg("Imported your earlier data to the server.");
                }}
              >
                Import to server
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  try {
                    window.localStorage.removeItem("cozy-homes:data");
                  } catch {}
                  setLegacy(null);
                }}
              >
                Dismiss
              </Button>
            </div>
          </Card>
        )}

        <Card
          title="Booking website"
          action={
            <a href="/" target="_blank" className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
              Open website <ExternalLink className="size-3" />
            </a>
          }
        >
          <label className="mb-4 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 accent-brand-700" checked={w.enabled} onChange={(e) => setW({ enabled: e.target.checked })} />
            <span>
              <span className="font-medium text-stone-800">Accept online bookings</span>
              <span className="block text-xs text-stone-500">Turn off to pause bookings. Your homes stay visible with your contact details.</span>
            </span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Headline on the home page" className="sm:col-span-2">
              {(id) => <Input id={id} value={w.tagline} maxLength={80} onChange={(e) => setW({ tagline: e.target.value })} />}
            </Field>
            <Field label="Introduction" className="sm:col-span-2">
              {(id) => <Textarea id={id} rows={2} value={w.intro} onChange={(e) => setW({ intro: e.target.value })} />}
            </Field>
            <Field label="Contact phone">
              {(id) => <Input id={id} value={w.contactPhone} placeholder="+255 7…" onChange={(e) => setW({ contactPhone: e.target.value })} />}
            </Field>
            <Field label="WhatsApp number">
              {(id) => <Input id={id} value={w.whatsapp} placeholder="+255 7…" onChange={(e) => setW({ whatsapp: e.target.value })} />}
            </Field>
            <Field label="Contact email (shown to guests)">
              {(id) => <Input id={id} type="email" value={w.contactEmail} onChange={(e) => setW({ contactEmail: e.target.value })} />}
            </Field>
            <Field label="Send new-booking alerts to" hint="Leave empty to use the contact email">
              {(id) => <Input id={id} type="email" value={w.notifyEmail} onChange={(e) => setW({ notifyEmail: e.target.value })} />}
            </Field>
            <Field label="Cancellation policy" className="sm:col-span-2">
              {(id) => <Textarea id={id} rows={3} value={w.cancellationPolicy} onChange={(e) => setW({ cancellationPolicy: e.target.value })} />}
            </Field>
            <Field label="Hold dates while the guest pays (minutes)">
              {(id) => (
                <Input id={id} type="number" min={10} max={120} value={w.holdMinutes} onChange={(e) => setW({ holdMinutes: Math.min(120, Math.max(10, Number(e.target.value) || 30)) })} />
              )}
            </Field>
            <Field label="Card fee you pay (%)" hint="Recorded as the booking's fee, so your revenue reports stay accurate">
              {(id) => (
                <Input id={id} type="number" min={0} max={15} step={0.1} value={w.paymentFeePercent} onChange={(e) => setW({ paymentFeePercent: Math.max(0, Number(e.target.value) || 0) })} />
              )}
            </Field>
          </div>
          <p className="mt-4 text-xs text-stone-500">
            Each home&apos;s photos, description and arrival details are edited on the Properties page, under Website listing.
          </p>
        </Card>

        <ManualPaymentsCard value={w.manualPayments} onChange={(manualPayments) => setW({ manualPayments })} />

        <Card title="Payments and email">
          {!status ? (
            <p className="text-sm text-stone-500">Checking…</p>
          ) : (
            <ul className="space-y-3 text-sm">
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>Card payments</span>
                {status.payment.provider === "pesapal" ? (
                  <Badge tone={status.payment.live ? "green" : "amber"}>Pesapal {status.payment.live ? "live" : "sandbox (test cards)"}</Badge>
                ) : status.payment.provider === "test" ? (
                  <Badge tone="amber">Test mode, no real charges</Badge>
                ) : (
                  <Badge tone="red">Not set up</Badge>
                )}
              </li>
              {status.pesapal && (
                <>
                  <li className="flex flex-wrap items-center justify-between gap-2">
                    <span>Pesapal keys</span>
                    <Badge tone={status.pesapal.keysOk ? "green" : "red"}>{status.pesapal.keysOk ? "Accepted by Pesapal" : "Rejected"}</Badge>
                  </li>
                  {status.pesapal.keysError && <li className="-mt-2 text-xs text-red-700">{status.pesapal.keysError}</li>}
                  <li className="flex flex-wrap items-center justify-between gap-2">
                    <span>Payment notifications</span>
                    <Badge tone={!status.pesapal.notifyOk ? "red" : status.pesapal.notifyIssue ? "amber" : "green"}>
                      {!status.pesapal.notifyOk ? "Pesapal can't reach this site" : status.pesapal.notifyIssue ? "Check" : "Public address"}
                    </Badge>
                  </li>
                  {status.pesapal.notifyIssue && (
                    <li className={cn("-mt-2 text-xs", status.pesapal.notifyOk ? "text-stone-500" : "text-red-700")}>{status.pesapal.notifyIssue}</li>
                  )}
                </>
              )}
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>Lipa Namba / bank transfer</span>
                {w.manualPayments.enabled && w.manualPayments.accounts.some((a) => a.number.trim()) ? (
                  <Badge tone="green">On, you confirm each payment</Badge>
                ) : w.manualPayments.enabled ? (
                  <Badge tone="amber">On, but no account added</Badge>
                ) : (
                  <Badge tone="gray">Off</Badge>
                )}
              </li>
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>Confirmation emails to guests and you</span>
                <Badge tone={status.email ? "green" : "gray"}>{status.email ? "On" : "Off: add SMTP settings"}</Badge>
              </li>
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>Portal password</span>
                <Badge tone={status.passwordSet ? "green" : "red"}>{status.passwordSet ? "Set" : "Not set: required before going online"}</Badge>
              </li>
              <li className="text-xs text-stone-500">
                These are set in the server&apos;s <code>.env.local</code> file. The README explains each one. Pesapal should call{" "}
                <code className="break-all">{status.siteUrl}/api/payments/pesapal/ipn</code> (registered automatically).
              </li>
            </ul>
          )}
        </Card>

        <Card title="Business">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name">
              {(id) => <Input id={id} value={s.businessName} onChange={(e) => updateSettings({ businessName: e.target.value })} />}
            </Field>
            <Field label="Currency" hint={`Preview: ${money(1234567)}`}>
              {(id) => (
                <Select id={id} value={s.currency} onChange={(e) => updateSettings({ currency: e.target.value })}>
                  {CURRENCIES.map(([c, n]) => (
                    <option key={c} value={c}>
                      {c} – {n}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Default check-in time">
              {(id) => <Input id={id} type="time" value={s.defaultCheckInTime} onChange={(e) => updateSettings({ defaultCheckInTime: e.target.value })} />}
            </Field>
            <Field label="Default check-out time">
              {(id) => <Input id={id} type="time" value={s.defaultCheckOutTime} onChange={(e) => updateSettings({ defaultCheckOutTime: e.target.value })} />}
            </Field>
          </div>
          <p className="mt-4 text-xs text-stone-500">Changing currency relabels amounts; it doesn&apos;t convert existing figures.</p>
        </Card>

        <Card title="Your data">
          <p className="mb-4 text-sm text-stone-600">
            Your data is saved on the server, so the portal and the website always see the same bookings. Download a backup regularly.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => downloadFile(`cozy-homes-backup-${today()}.json`, JSON.stringify(data, null, 2), "application/json")}>
              <Download className="size-4" /> Download backup
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Restore from backup
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImport(f);
                e.target.value = "";
              }}
            />
          </div>
          {msg && <p className="mt-3 text-sm text-brand-700">{msg}</p>}

          <div className="mt-6 border-t border-stone-100 pt-5">
            <p className="mb-3 text-sm font-medium text-stone-800">Start over</p>
            {confirm ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                {confirm === "reset" ? "Replace everything with demo data (3 sample homes and a year of made-up bookings)?" : "Delete all bookings, inventory and bills, and go back to just your own homes (Cozy Haven 01)?"} This can&apos;t be undone.
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    if (confirm === "reset") resetDemo();
                    else clearAll();
                    setConfirm(null);
                    setMsg(confirm === "reset" ? "Demo data loaded." : "Started fresh with your homes.");
                  }}
                >
                  Yes, continue
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setConfirm("clear")}>
                  <Trash2 className="size-4" /> Start fresh with my homes
                </Button>
                <Button variant="ghost" onClick={() => setConfirm("reset")}>
                  <RotateCcw className="size-4" /> Load demo data to explore
                </Button>
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}

/** Lipa Namba and bank accounts guests can pay into; the owner confirms each payment by hand. */
function ManualPaymentsCard({ value: mp, onChange }: { value: ManualPaymentSettings; onChange: (v: ManualPaymentSettings) => void }) {
  const set = (patch: Partial<ManualPaymentSettings>) => onChange({ ...mp, ...patch });
  const setAccount = (id: string, patch: Partial<PaymentAccount>) =>
    set({ accounts: mp.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const add = (kind: PaymentAccount["kind"]) =>
    set({
      accounts: [
        ...mp.accounts,
        { id: newId("acct"), kind, label: kind === "bank" ? "" : "M-Pesa Lipa Namba", number: "", name: "", details: "" },
      ],
    });
  const ready = mp.accounts.some((a) => a.number.trim());

  return (
    <Card title="Lipa Namba and bank transfer">
      <label className="mb-4 flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 accent-brand-700" checked={mp.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        <span>
          <span className="font-medium text-stone-800">Let guests pay by Lipa Namba or bank transfer</span>
          <span className="block text-xs text-stone-500">
            Guests see your payment details after booking and send you the transaction code. You check it arrived, then open the booking and
            press <b>Mark as paid</b>. Use it on its own until card payments are set up, or alongside them.
          </span>
        </span>
      </label>
      {mp.enabled && !ready && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Add at least one Lipa Namba or bank account below. Until then guests can&apos;t choose this option.
        </p>
      )}

      <ul className="space-y-3">
        {mp.accounts.map((a) => (
          <li key={a.id} className="rounded-xl border border-stone-200 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-medium text-stone-800">
                {a.kind === "bank" ? <Landmark className="size-4" /> : <Smartphone className="size-4" />}
                {a.kind === "bank" ? "Bank account" : "Lipa Namba (mobile money)"}
              </p>
              <Button size="sm" variant="ghost" onClick={() => set({ accounts: mp.accounts.filter((x) => x.id !== a.id) })}>
                <Trash2 className="size-3.5" /> Remove
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={a.kind === "bank" ? "Bank" : "Network / label"}>
                {(id) => (
                  <Input
                    id={id}
                    value={a.label}
                    maxLength={60}
                    placeholder={a.kind === "bank" ? "e.g. CRDB Bank" : "e.g. M-Pesa Lipa Namba"}
                    onChange={(e) => setAccount(a.id, { label: e.target.value })}
                  />
                )}
              </Field>
              <Field label={a.kind === "bank" ? "Account number" : "Lipa Namba"}>
                {(id) => <Input id={id} value={a.number} maxLength={40} className="tnum" onChange={(e) => setAccount(a.id, { number: e.target.value })} />}
              </Field>
              <Field label="Registered name" hint="The name guests see when they pay, so they know it's you">
                {(id) => <Input id={id} value={a.name} maxLength={80} onChange={(e) => setAccount(a.id, { name: e.target.value })} />}
              </Field>
              <Field label="Other details (optional)" hint={a.kind === "bank" ? "Branch, SWIFT code for guests abroad" : undefined}>
                {(id) => <Input id={id} value={a.details} maxLength={300} onChange={(e) => setAccount(a.id, { details: e.target.value })} />}
              </Field>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => add("mobile")} disabled={mp.accounts.length >= 8}>
          <Plus className="size-3.5" /> Add Lipa Namba
        </Button>
        <Button size="sm" variant="secondary" onClick={() => add("bank")} disabled={mp.accounts.length >= 8}>
          <Plus className="size-3.5" /> Add bank account
        </Button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Hold dates while the guest pays (hours)" hint="After this, unpaid dates open up again. Once a guest sends their code, the dates stay held until you decide.">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={1}
              max={72}
              value={mp.holdHours}
              onChange={(e) => set({ holdHours: Math.min(72, Math.max(1, Number(e.target.value) || 24)) })}
            />
          )}
        </Field>
        <Field label="Note to guests (optional)" hint="Shown with your payment details">
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              maxLength={600}
              value={mp.note}
              placeholder="e.g. Paying from abroad? WhatsApp us and we'll help."
              onChange={(e) => set({ note: e.target.value })}
            />
          )}
        </Field>
      </div>
    </Card>
  );
}

export default portalPage(SettingsPage);

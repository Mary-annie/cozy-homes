"use client";

import { Check, Copy, Landmark, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import type { PaymentAccount } from "@/lib/types";

const field =
  "w-full rounded-xl border border-site-line bg-site-card px-4 py-3 text-base text-site-ink placeholder:text-site-muted/60 focus:border-site-pine focus:ring-2 focus:ring-site-pine/20 focus:outline-none";

/** "Dates held until Mon 30 Nov, 18:22" in the guest's own time zone (rendered after load to avoid a server/browser mismatch). */
const noSubscribe = () => () => {};

export function HoldDeadline({ iso }: { iso: string }) {
  // false while rendering on the server and hydrating, true in the browser afterwards
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!inBrowser) return null;
  const text = new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <p className="mt-3 inline-block rounded-full bg-site-sea px-3 py-1.5 text-sm font-medium text-site-ink">Your dates are held until {text}</p>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={() => {
        navigator.clipboard?.writeText(value).then(
          () => {
            setDone(true);
            window.setTimeout(() => setDone(false), 1500);
          },
          () => {},
        );
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-site-line px-2 py-1 text-xs font-medium text-site-muted hover:border-site-ink hover:text-site-ink"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {done ? "Copied" : "Copy"}
    </button>
  );
}

/** Where to send the money: each Lipa Namba / bank account the owner has set up. */
export function ManualPaymentDetails({
  amount,
  reference,
  accounts,
  note,
}: {
  amount: string;
  reference: string;
  accounts: PaymentAccount[];
  note: string;
}) {
  return (
    <section className="rounded-[24px] border border-site-line bg-site-card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">How to pay</h2>
        <p className="tnum text-lg font-semibold">{amount}</p>
      </div>
      {accounts.length === 0 ? (
        <p className="mt-4 text-site-muted">Contact us and we&apos;ll send you our payment details.</p>
      ) : (
        <ul className="mt-4 divide-y divide-site-line">
          {accounts.map((a) => (
            <li key={a.id} className="py-4 first:pt-0 last:pb-0">
              <p className="flex items-center gap-2 text-sm text-site-muted">
                {a.kind === "bank" ? <Landmark className="size-4" /> : <Smartphone className="size-4" />}
                {a.label || (a.kind === "bank" ? "Bank transfer" : "Lipa Namba")}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-3">
                <span className="tnum text-2xl font-semibold tracking-wide">{a.number}</span>
                <CopyButton value={a.number.replace(/\s/g, "")} label={a.kind === "bank" ? "account number" : "Lipa Namba"} />
              </p>
              {a.name && <p className="mt-1 text-sm">Name: {a.name}</p>}
              {a.details && <p className="mt-1 text-sm whitespace-pre-line text-site-muted">{a.details}</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-5 flex flex-wrap items-center gap-2 rounded-xl bg-site-sea p-3 text-sm">
        <span>
          If you can add a reference or description, use <b className="tnum">{reference}</b>
        </span>
        <CopyButton value={reference} label="booking reference" />
      </p>
      {note && <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-site-muted">{note}</p>}
    </section>
  );
}

/** "I've paid": the guest sends the transaction code from their SMS or bank receipt. */
export function ReportPayment({ reference, token, again }: { reference: string; token: string; again?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [paidFrom, setPaidFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(!again);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-site-muted underline underline-offset-4 hover:text-site-ink">
        Sent the wrong code? Send it again
      </button>
    );
  }

  return (
    <form
      className="rounded-[24px] border border-site-line bg-site-card p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const r = await fetch("/api/public/bookings/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ref: reference, t: token, code, paidFrom }),
        }).catch(() => null);
        const body = r ? await r.json().catch(() => ({})) : {};
        setBusy(false);
        if (r?.ok) {
          setCode("");
          router.refresh();
          return;
        }
        setError(body.error ?? "We couldn't reach the server. Check your connection and try again.");
      }}
    >
      <h2 className="text-xl font-semibold">{again ? "Send your code again" : "Already paid?"}</h2>
      <p className="mt-1 text-sm leading-relaxed text-site-muted">
        Enter the transaction code from your M-Pesa, Mixx by Yas or Airtel Money SMS, or your bank receipt, so we can match your payment.
      </p>
      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm text-site-muted">Transaction code</span>
        <input
          className={`${field} tnum uppercase`}
          required
          minLength={4}
          maxLength={40}
          autoComplete="off"
          placeholder="e.g. QK41ABC2XY"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      <label className="mt-3 block">
        <span className="mb-1.5 block text-sm text-site-muted">Paid from (optional)</span>
        <input
          className={field}
          maxLength={80}
          placeholder="Phone number or name on the account"
          value={paidFrom}
          onChange={(e) => setPaidFrom(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || code.trim().length < 4}
        className="mt-4 w-full rounded-xl bg-site-pine px-6 py-3.5 font-semibold text-white hover:bg-site-deep disabled:opacity-50"
      >
        {busy ? "Sending…" : "I've paid"}
      </button>
    </form>
  );
}

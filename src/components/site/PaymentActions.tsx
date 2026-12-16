"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-checks a pending payment every few seconds (by default for up to 3 minutes). */
export function PaymentWatcher({ everyMs = 4000, maxTries = 45, quiet = false }: { everyMs?: number; maxTries?: number; quiet?: boolean }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries >= maxTries) return;
    const id = window.setTimeout(() => {
      router.refresh();
      setTries((t) => t + 1);
    }, everyMs);
    return () => window.clearTimeout(id);
  }, [tries, router, everyMs, maxTries]);
  return tries >= maxTries && !quiet ? (
    <p className="mt-4 text-sm text-site-muted">
      Still waiting. If money left your account, don&apos;t pay again. Contact us with your booking reference and we&apos;ll sort it out.
    </p>
  ) : null;
}

export function RetryPayment({ reference, token, label = "Try paying again" }: { reference: string; token: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-6">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await fetch("/api/public/bookings/retry", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ref: reference, t: token }),
          }).catch(() => null);
          const body = r ? await r.json().catch(() => ({})) : {};
          if (r?.ok && body.redirectUrl) return window.location.assign(body.redirectUrl);
          setBusy(false);
          setError(body.error ?? "We couldn't reach the server. Please try again.");
        }}
        className="rounded-xl bg-site-pine px-6 py-3.5 font-semibold text-white hover:bg-site-deep disabled:opacity-50"
      >
        {busy ? "Opening payment…" : label}
      </button>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function TestPayButtons({ reference, token }: { reference: string; token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (outcome: "pay" | "fail") => {
    setBusy(outcome);
    await fetch("/api/payments/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: reference, t: token, outcome }),
    }).catch(() => null);
    router.push(`/book/confirmation?ref=${encodeURIComponent(reference)}&t=${encodeURIComponent(token)}`);
  };
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <button
        type="button"
        disabled={!!busy}
        onClick={() => go("pay")}
        className="rounded-xl bg-site-pine px-6 py-3.5 font-semibold text-white hover:bg-site-deep disabled:opacity-50"
      >
        {busy === "pay" ? "Processing…" : "Simulate a successful payment"}
      </button>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => go("fail")}
        className="rounded-xl border border-site-ink px-6 py-3.5 font-medium disabled:opacity-50"
      >
        Simulate a declined card
      </button>
    </div>
  );
}

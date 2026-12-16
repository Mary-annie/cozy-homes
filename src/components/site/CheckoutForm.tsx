"use client";

import { CalendarCheck, CreditCard, Lock, Smartphone } from "lucide-react";
import { useState } from "react";

const COUNTRIES: [string, string][] = [
  ["TZ", "Tanzania"],
  ["KE", "Kenya"],
  ["UG", "Uganda"],
  ["RW", "Rwanda"],
  ["ZA", "South Africa"],
  ["GB", "United Kingdom"],
  ["US", "United States"],
  ["DE", "Germany"],
  ["FR", "France"],
  ["IT", "Italy"],
  ["NL", "Netherlands"],
  ["IN", "India"],
  ["AE", "United Arab Emirates"],
  ["CN", "China"],
  ["", "Other"],
];

const field =
  "w-full rounded-xl border border-site-line bg-site-card px-4 py-3 text-base text-site-ink placeholder:text-site-muted/60 focus:border-site-pine focus:ring-2 focus:ring-site-pine/20 focus:outline-none";

type Method = "card" | "manual";

export function CheckoutForm(props: {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  maxGuests: number;
  holdMinutes: number;
  holdHours: number;
  /** card payments: Pesapal, the local test simulator, or not available */
  card: "pesapal" | "test" | null;
  /** Lipa Namba / bank transfer available */
  manual: boolean;
  policy: string;
  houseRules: string;
}) {
  const [method, setMethod] = useState<Method>(props.card ? "card" : "manual");
  const [f, setF] = useState({ name: "", email: "", phone: "", country: "TZ", notes: "", guests: props.guests, acceptTerms: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch("/api/public/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, method, propertyId: props.propertyId, checkIn: props.checkIn, checkOut: props.checkOut }),
    }).catch(() => null);
    const body = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && body.redirectUrl) {
      window.location.assign(body.redirectUrl);
      return;
    }
    setBusy(false);
    setError(body.error ?? "We couldn't reach the server. Check your connection and try again.");
  };

  return (
    <form onSubmit={submit} className="space-y-8">
      <section>
        <h2 className="text-xl font-semibold">Who&apos;s staying</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-sm text-site-muted">Full name of the lead guest</span>
            <input className={field} required autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm text-site-muted">Email</span>
            <input className={field} type="email" required autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm text-site-muted">Phone or WhatsApp</span>
            <input
              className={field}
              type="tel"
              required
              autoComplete="tel"
              placeholder="+255 7…"
              value={f.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </label>
          <label>
            <span className="mb-1.5 block text-sm text-site-muted">Country</span>
            <select className={field} value={f.country} onChange={(e) => set("country", e.target.value)} autoComplete="country">
              {COUNTRIES.map(([c, n]) => (
                <option key={n} value={c}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1.5 block text-sm text-site-muted">Number of guests</span>
            <select className={field} value={f.guests} onChange={(e) => set("guests", Number(e.target.value))}>
              {Array.from({ length: props.maxGuests }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-sm text-site-muted">Anything we should know? (optional)</span>
            <textarea
              className={field}
              rows={3}
              maxLength={600}
              placeholder="Arrival time, flight number, travelling with children…"
              value={f.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Before you pay</h2>
        {props.houseRules && (
          <div>
            <p className="text-sm font-medium">House rules</p>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-site-muted">{props.houseRules}</p>
          </div>
        )}
        <div>
          <p className="text-sm font-medium">Cancellations</p>
          <p className="mt-1 text-sm leading-relaxed text-site-muted">{props.policy}</p>
        </div>
        <label className="flex items-start gap-3 rounded-xl border border-site-line bg-site-card p-4">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-site-pine"
            checked={f.acceptTerms}
            onChange={(e) => set("acceptTerms", e.target.checked)}
          />
          <span className="text-sm">I agree to the house rules and the cancellation policy.</span>
        </label>
      </section>

      <section>
        <h2 className="text-xl font-semibold">How you&apos;ll pay</h2>
        {props.card && props.manual ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
            <MethodOption
              checked={method === "card"}
              onSelect={() => setMethod("card")}
              icon={<CreditCard className="size-5" />}
              title="Card"
              body="Visa or Mastercard on Pesapal's secure page. Your booking is confirmed straight away."
            />
            <MethodOption
              checked={method === "manual"}
              onSelect={() => setMethod("manual")}
              icon={<Smartphone className="size-5" />}
              title="Lipa Namba or bank transfer"
              body={`Pay by mobile money or bank. We hold your dates for ${hoursLabel(props.holdHours)} and confirm as soon as your payment arrives.`}
            />
          </div>
        ) : method === "manual" ? (
          <p className="mt-3 flex items-start gap-3 rounded-xl border border-site-line bg-site-card p-4 text-sm leading-relaxed">
            <Smartphone className="mt-0.5 size-5 shrink-0 text-site-pine" />
            <span>
              <b>Lipa Namba (mobile money) or bank transfer.</b> On the next page you&apos;ll see our payment details. We hold your dates for{" "}
              {hoursLabel(props.holdHours)} and confirm your booking as soon as your payment arrives.
            </span>
          </p>
        ) : (
          <p className="mt-3 flex items-start gap-3 rounded-xl border border-site-line bg-site-card p-4 text-sm leading-relaxed">
            <CreditCard className="mt-0.5 size-5 shrink-0 text-site-pine" />
            <span>
              <b>Card.</b> Visa or Mastercard on Pesapal&apos;s secure page. Your booking is confirmed straight away.
            </span>
          </p>
        )}
      </section>

      {method === "card" && props.card === "test" && (
        <p className="rounded-xl border-2 border-dashed border-site-sun bg-site-sun/15 p-4 text-sm">
          <b>Test mode.</b> Payments are simulated. No card is charged until the owner connects Pesapal.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={busy || !f.acceptTerms}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-site-pine px-6 py-4 text-lg font-semibold text-white transition-colors hover:bg-site-deep disabled:opacity-50 sm:w-auto"
        >
          {method === "card" ? <CreditCard className="size-5" /> : <CalendarCheck className="size-5" />}
          {busy ? "Holding your dates…" : method === "card" ? "Pay by card" : "Hold my dates and see how to pay"}
        </button>
        <p className="mt-3 flex items-start gap-2 text-sm text-site-muted">
          <Lock className="mt-0.5 size-4 shrink-0" />
          {method === "card"
            ? `You'll enter your card on Pesapal's secure page. We hold these dates for ${props.holdMinutes} minutes while you pay.`
            : `Nothing is charged now. We hold these dates for ${hoursLabel(props.holdHours)} while you pay.`}
        </p>
      </div>
    </form>
  );
}

const hoursLabel = (h: number) => `${h} hour${h === 1 ? "" : "s"}`;

function MethodOption({
  checked,
  onSelect,
  icon,
  title,
  body,
}: {
  checked: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-site-card p-4 transition-colors ${
        checked ? "border-site-pine ring-2 ring-site-pine/20" : "border-site-line hover:border-site-ink/40"
      }`}
    >
      <input type="radio" name="payment-method" className="mt-1 size-4 accent-site-pine" checked={checked} onChange={onSelect} />
      <span>
        <span className="flex items-center gap-2 font-medium text-site-ink">
          {icon} {title}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-site-muted">{body}</span>
      </span>
    </label>
  );
}

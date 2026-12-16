import { CircleCheck, CircleX, Clock, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { formatMoney, niceDate, nightsLabel } from "@/components/site/format";
import { PropertyImage } from "@/components/site/HomeArt";
import { HoldDeadline, ManualPaymentDetails, ReportPayment } from "@/components/site/ManualPayment";
import { PaymentWatcher, RetryPayment } from "@/components/site/PaymentActions";
import { diffDays } from "@/lib/dates";
import { bookingTotal, expireStaleHolds, findGuestBooking, refreshPayment } from "@/lib/server/booking";
import { emailEnabled } from "@/lib/server/mailer";

export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

export default function ConfirmationPage({ searchParams }: PageProps<"/book/confirmation">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[60vh] max-w-6xl px-4" />}>
      <Confirmation searchParams={searchParams} />
    </Suspense>
  );
}

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Confirmation({ searchParams }: Pick<PageProps<"/book/confirmation">, "searchParams">) {
  await connection();
  const sp = await searchParams;
  const ref = pick(sp.ref);
  const token = pick(sp.t);

  // Pesapal adds OrderTrackingId when it sends the guest back. A declined card can be retried
  // on Pesapal's page within the same order, so "failed" isn't final until Pesapal says so.
  const fromPesapal = Boolean(pick(sp.OrderTrackingId));
  let found = await findGuestBooking(ref, token);
  const ps = found?.booking.payment?.status;
  if (ps === "pending" || ps === "failed" || (fromPesapal && ps === "expired")) {
    await refreshPayment((b) => b.id === found!.booking.id);
    found = await findGuestBooking(ref, token);
  }
  // Still unpaid after the hold ran out: release it now (the portal does this too, but only
  // while it's open), so the guest sees "hold has ended" and can book again, not a spinner.
  const h = found?.booking;
  if (h && h.status === "pending" && h.payment?.status === "pending" && h.holdExpiresAt && h.holdExpiresAt < new Date().toISOString()) {
    await expireStaleHolds();
    found = await findGuestBooking(ref, token);
  }

  if (!found) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <h1 className="site-display text-4xl font-semibold">We couldn&apos;t find that booking</h1>
        <p className="mt-4 text-lg text-site-muted">
          Check that you opened the full link from your email. If you paid and something looks wrong, contact us with your booking reference.
        </p>
      </div>
    );
  }

  const { booking: b, property: p, settings } = found;
  const money = (n: number) => formatMoney(n, settings.currency, settings.locale);
  const pay = b.payment!;
  const paid = pay.status === "paid";
  const confirmed = paid && b.status !== "cancelled" && b.status !== "pending";
  const clash = paid && b.status === "pending";
  const holdActive = b.holdExpiresAt ? b.holdExpiresAt > new Date().toISOString() : false;
  const nights = diffDays(b.checkIn, b.checkOut);
  // Lipa Namba / bank transfer: the guest pays outside the site and we confirm by hand
  const manual = pay.provider === "manual";
  const reported = manual && Boolean(pay.reportedAt);
  const manualOpen = manual && !paid && (pay.status === "pending" || pay.status === "expired" || pay.status === "failed");
  const accounts = settings.website.manualPayments.accounts.filter((a) => a.number.trim());

  let icon = <Clock className="size-10 text-site-pine" />;
  let title = "Waiting for your payment";
  let body = "This usually takes a few seconds. This page updates by itself, so there's no need to pay again.";
  if (manual && !paid && pay.status === "pending") {
    if (reported) {
      title = "Thanks, we're checking your payment";
      body = `You sent transaction code ${pay.guestCode}. We'll confirm your booking as soon as we've matched your payment, usually within a few hours. Your dates stay held in the meantime.`;
    } else {
      title = "Your dates are held. Now send your payment";
      body = `Pay ${money(pay.amount)} using one of the options below. When you've paid, enter the transaction code from your SMS or receipt so we can match it, and we'll confirm your booking.`;
    }
  } else if (manual && !paid && pay.issue === "clash") {
    title = "Thanks, we've got your payment details";
    body = `You sent transaction code ${pay.guestCode}. Your hold had ended and those nights have since been booked by someone else, so we'll contact you today to move your dates or refund you in full.`;
  } else if (manual && !paid && pay.status === "failed") {
    icon = <CircleX className="size-10 text-red-700" />;
    title = "We couldn't find your payment";
    body =
      "We haven't received a payment for this booking, so the dates were released. If you did pay, enter your transaction code below or contact us with your receipt, and we'll sort it out.";
  } else if (manual && !paid && pay.status === "expired") {
    icon = <CircleX className="size-10 text-site-muted" />;
    title = "This booking hold has ended";
    body =
      "We didn't receive your payment in time, so the dates were released. If you've already paid, enter your transaction code below and we'll check it. Otherwise you can hold the dates again if they're still free.";
  } else if (confirmed) {
    icon = <CircleCheck className="size-10 text-site-pine" />;
    title = "You're booked.";
    body = emailEnabled()
      ? `We've sent a confirmation to ${b.guestEmail}. Keep your booking reference handy.`
      : "Keep your booking reference handy. You'll need it when you arrive.";
  } else if (clash) {
    title = "Payment received, and we'll be in touch";
    body =
      pay.issue === "amount"
        ? "We've received your payment and are checking one detail with our payment provider before we confirm your stay. We'll contact you today. There's no need to pay again."
        : "Your payment came through after your hold ended and someone else booked those nights. We'll contact you today to move your dates or refund you in full.";
  } else if (pay.status === "failed") {
    icon = <CircleX className="size-10 text-red-700" />;
    title = "Your card payment didn't go through";
    body = holdActive
      ? "No money was taken. Your dates are still held for a little longer, so you can try again with the same or a different card."
      : "No money was taken, and the hold on your dates has ended. You can try again if the dates are still free.";
  } else if (pay.status === "expired" || b.status === "cancelled") {
    icon = <CircleX className="size-10 text-site-muted" />;
    title = "This booking hold has ended";
    body = "Payment wasn't completed in time, so the dates were released. If they're still free, you can pick up where you left off.";
  } else if (pay.status === "refunded") {
    title = "This booking was refunded";
    body = manual ? "Your payment has been returned to you." : "Your payment has been returned to your card.";
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="max-w-2xl">
        {icon}
        <h1 className="site-display mt-4 text-[clamp(2.4rem,6vw,4.4rem)] leading-[0.98] font-semibold">{title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-site-muted">{body}</p>
        {manual && !paid && pay.status === "pending" && !reported && holdActive && b.holdExpiresAt && <HoldDeadline iso={b.holdExpiresAt} />}
        {/* a card result arrives in seconds; an owner checking a bank statement can take hours */}
        {pay.status === "pending" && !paid && (manual ? <PaymentWatcher everyMs={30_000} maxTries={120} quiet /> : <PaymentWatcher />)}
        {!manual && (pay.status === "failed" || pay.status === "expired" || (b.status === "cancelled" && !paid)) && (
          <RetryPayment reference={b.reference!} token={b.guestToken!} label={pay.status === "failed" ? "Try paying again" : "Book these dates again"} />
        )}
      </div>

      {manualOpen && (
        <div className="mt-10 grid max-w-4xl gap-8 md:grid-cols-[1.2fr_1fr]">
          {(!reported || pay.status !== "pending") && pay.issue !== "clash" && (
            <ManualPaymentDetails
              amount={money(pay.amount)}
              reference={b.reference!}
              accounts={accounts}
              note={settings.website.manualPayments.note}
            />
          )}
          <div className="space-y-6">
            <ReportPayment reference={b.reference!} token={b.guestToken!} again={reported && (pay.status === "pending" || pay.issue === "clash")} />
            {pay.status !== "pending" && pay.issue !== "clash" && (
              <div className="border-t border-site-line pt-5">
                <p className="text-sm text-site-muted">Haven&apos;t paid yet?</p>
                <RetryPayment reference={b.reference!} token={b.guestToken!} label="Hold these dates again" />
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-12 grid gap-8 md:grid-cols-[1.1fr_1fr]">
        <section className="rounded-[24px] border border-site-line bg-site-card p-6">
          <p className="text-sm text-site-muted">Booking reference</p>
          <p className="site-display tnum mt-1 text-4xl font-semibold tracking-wide">{b.reference}</p>
          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-site-line pt-6">
            <div>
              <dt className="text-sm text-site-muted">Check-in</dt>
              <dd className="font-medium">{niceDate(b.checkIn)}</dd>
              <dd className="text-sm text-site-muted">from {b.checkInTime}</dd>
            </div>
            <div>
              <dt className="text-sm text-site-muted">Check-out</dt>
              <dd className="font-medium">{niceDate(b.checkOut)}</dd>
              <dd className="text-sm text-site-muted">by {b.checkOutTime}</dd>
            </div>
            <div>
              <dt className="text-sm text-site-muted">Guests</dt>
              <dd className="font-medium">
                {b.guests}, {nightsLabel(nights)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-site-muted">{paid ? "Paid" : "Total"}</dt>
              <dd className="tnum font-medium">{money(bookingTotal(b))}</dd>
              {paid && pay.method && <dd className="text-sm text-site-muted">{pay.method}</dd>}
            </div>
            <div className="col-span-2">
              <dt className="text-sm text-site-muted">Lead guest</dt>
              <dd className="font-medium">{b.guestName}</dd>
            </div>
          </dl>
        </section>

        {p && (
          <section className="overflow-hidden rounded-[24px] border border-site-line bg-site-card">
            <PropertyImage property={p} wide className="aspect-[16/9] w-full" />
            <div className="p-6">
              <p className="site-display text-2xl font-semibold">{p.name}</p>
              <p className="mt-1 flex items-center gap-1.5 text-site-muted">
                <MapPin className="size-4" /> {[p.address, p.city].filter(Boolean).join(", ")}
              </p>
              {confirmed && p.arrivalInfo && (
                <div className="mt-5 rounded-xl bg-site-sea p-4">
                  <p className="font-medium">Arrival details</p>
                  <p className="mt-1 leading-relaxed whitespace-pre-line">{p.arrivalInfo}</p>
                </div>
              )}
              {(settings.website.contactPhone || settings.website.contactEmail) && (
                <p className="mt-5 text-sm text-site-muted">
                  Questions? {settings.website.contactPhone && <>Call {settings.website.contactPhone}</>}
                  {settings.website.contactPhone && settings.website.contactEmail && " or email "}
                  {settings.website.contactEmail && <a className="underline" href={`mailto:${settings.website.contactEmail}`}>{settings.website.contactEmail}</a>}
                  .
                </p>
              )}
            </div>
          </section>
        )}
      </div>

      <Link href="/" className="mt-10 inline-block text-site-muted underline-offset-4 hover:text-site-ink hover:underline">
        Back to {settings.businessName}
      </Link>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { formatMoney, niceDate } from "@/components/site/format";
import { TestPayButtons } from "@/components/site/PaymentActions";
import { bookingTotal, findGuestBooking } from "@/lib/server/booking";
import { checkoutUrl, paymentConfig } from "@/lib/server/payments";

export const metadata: Metadata = { title: "Test payment", robots: { index: false } };

/** Stands in for Pesapal's card page while the site is in test mode. */
export default function TestPayPage({ searchParams }: PageProps<"/pay/test">) {
  return (
    <Suspense fallback={null}>
      <TestPay searchParams={searchParams} />
    </Suspense>
  );
}

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function TestPay({ searchParams }: Pick<PageProps<"/pay/test">, "searchParams">) {
  await connection();
  const sp = await searchParams;
  const ref = pick(sp.ref);
  const t = pick(sp.t);
  const found = paymentConfig().provider === "test" ? await findGuestBooking(ref, t) : null;

  if (!found) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24">
        <h1 className="site-display text-4xl font-semibold">Test payments are switched off</h1>
      </div>
    );
  }
  const { booking: b, property: p, settings } = found;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="rounded-[24px] border-2 border-dashed border-site-sun bg-site-card p-8">
        <p className="inline-block rounded-full bg-site-sun px-3 py-1 text-sm font-semibold">Test mode, no real payment</p>
        <h1 className="site-display mt-5 text-4xl font-semibold">Simulated card payment</h1>
        <p className="mt-3 leading-relaxed text-site-muted">
          Once Pesapal is connected, guests see Pesapal&apos;s secure card page here. For now, choose what should happen to try the rest of the flow.
        </p>
        <dl className="mt-6 space-y-1 border-t border-site-line pt-5">
          <div className="flex justify-between">
            <dt className="text-site-muted">Booking</dt>
            <dd className="font-medium">{b.reference}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-site-muted">Home</dt>
            <dd>{p?.name}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-site-muted">Dates</dt>
            <dd>
              {niceDate(b.checkIn)} to {niceDate(b.checkOut)}
            </dd>
          </div>
          <div className="flex justify-between text-lg font-semibold">
            <dt>Amount</dt>
            <dd className="tnum">{formatMoney(bookingTotal(b), settings.currency, settings.locale)}</dd>
          </div>
        </dl>
        <TestPayButtons reference={b.reference!} token={b.guestToken!} />
        {p && (
          <Link
            href={checkoutUrl("", b, p)}
            className="mt-5 inline-block text-sm text-site-muted underline-offset-4 hover:text-site-ink hover:underline"
          >
            Cancel and go back
          </Link>
        )}
      </div>
    </div>
  );
}

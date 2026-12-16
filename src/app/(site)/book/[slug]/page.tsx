import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/site/CheckoutForm";
import { formatMoney, niceDate, nightsLabel } from "@/components/site/format";
import { PropertyImage } from "@/components/site/HomeArt";
import { today } from "@/lib/dates";
import { quoteStay } from "@/lib/pricing";
import { HOLD_COOKIE, parseHoldCookie, propertyBySlug } from "@/lib/server/booking";
import { bookingPayments } from "@/lib/server/payments";

export const metadata: Metadata = { title: "Book your stay", robots: { index: false } };

export default function BookPage({ params, searchParams }: PageProps<"/book/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[70vh] max-w-6xl px-4" />}>
      <Book params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Book({ params, searchParams }: PageProps<"/book/[slug]">) {
  await connection();
  const { slug } = await params;
  const sp = await searchParams;
  const hold = parseHoldCookie((await cookies()).get(HOLD_COOKIE)?.value);
  const found = await propertyBySlug(slug, hold);
  if (!found) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <h1 className="site-display text-4xl font-semibold">This home isn&apos;t available to book</h1>
        <Link href="/#homes" className="mt-6 inline-block underline underline-offset-4">
          See all homes
        </Link>
      </div>
    );
  }
  const { property: p, settings, ranges, ownBooking: own } = found;
  const checkIn = pick(sp.checkIn);
  const checkOut = pick(sp.checkOut);
  const guests = Number(pick(sp.guests)) || 1;

  // Guest already paid for exactly these dates and came back (e.g. browser Back): don't let them pay twice.
  if (own && own.payment?.status === "paid" && own.checkIn === checkIn && own.checkOut === checkOut) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="site-display text-4xl font-semibold">You&apos;ve already booked these dates</h1>
        <p className="mt-4 text-lg text-site-muted">
          Your payment for {p.name}, {niceDate(checkIn)} to {niceDate(checkOut)}, went through. There&apos;s no need to pay again.
        </p>
        <Link
          href={`/book/confirmation?ref=${encodeURIComponent(own.reference!)}&t=${encodeURIComponent(own.guestToken!)}`}
          className="mt-8 inline-block rounded-xl bg-site-pine px-5 py-3 font-semibold text-white"
        >
          View booking {own.reference}
        </Link>
      </div>
    );
  }
  const q = quoteStay(p, checkIn, checkOut, guests, ranges, today());
  const pay = bookingPayments(settings.website);
  const money = (n: number) => formatMoney(n, settings.currency, settings.locale);
  const back = `/stays/${p.slug}${checkIn ? `?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}` : ""}#dates`;

  if (!q.ok || !settings.website.enabled || !pay.open) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="site-display text-4xl font-semibold">
          {!q.ok ? "Those dates can't be booked" : "Online booking isn't open right now"}
        </h1>
        <p className="mt-4 text-lg text-site-muted">
          {!q.ok ? q.error : !settings.website.enabled ? "Please contact us to book these dates." : pay.reason}
        </p>
        <Link href={back} className="mt-8 inline-block rounded-xl bg-site-pine px-5 py-3 font-semibold text-white">
          Choose other dates
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm text-site-muted hover:text-site-ink">
        <ArrowLeft className="size-4" /> Change dates
      </Link>
      <h1 className="site-display mt-6 text-[clamp(2.2rem,5vw,3.6rem)] leading-none font-semibold">{pay.card ? "Confirm and pay" : "Confirm your booking"}</h1>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        <CheckoutForm
          propertyId={p.id}
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          maxGuests={p.maxGuests}
          holdMinutes={settings.website.holdMinutes}
          holdHours={settings.website.manualPayments.holdHours}
          card={pay.card}
          manual={pay.manual}
          policy={settings.website.cancellationPolicy}
          houseRules={p.houseRules ?? ""}
        />

        <aside className="order-first lg:order-none">
          <div className="sticky top-6 overflow-hidden rounded-[24px] border border-site-line bg-site-card">
            <PropertyImage property={p} wide className="aspect-[16/9] w-full" />
            <div className="p-6">
              <p className="site-display text-2xl font-semibold">{p.name}</p>
              <p className="text-site-muted">{p.city}</p>
              <dl className="mt-5 grid grid-cols-2 gap-4 border-y border-site-line py-4 text-sm">
                <div>
                  <dt className="text-site-muted">Check-in</dt>
                  <dd className="font-medium">{niceDate(checkIn)}</dd>
                  <dd className="text-site-muted">from {settings.defaultCheckInTime}</dd>
                </div>
                <div>
                  <dt className="text-site-muted">Check-out</dt>
                  <dd className="font-medium">{niceDate(checkOut)}</dd>
                  <dd className="text-site-muted">by {settings.defaultCheckOutTime}</dd>
                </div>
              </dl>
              <dl className="tnum mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-site-muted">
                    {money(p.nightlyRate)} × {nightsLabel(q.nights)}
                  </dt>
                  <dd>{money(p.nightlyRate * q.nights)}</dd>
                </div>
                {p.cleaningFee > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-site-muted">Cleaning fee</dt>
                    <dd>{money(p.cleaningFee)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-site-line pt-3 text-lg font-semibold">
                  <dt>Total ({settings.currency})</dt>
                  <dd>{money(q.total)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

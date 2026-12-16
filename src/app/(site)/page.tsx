import { connection } from "next/server";
import { Suspense } from "react";
import { HomesBrowser } from "@/components/site/HomesBrowser";
import { today } from "@/lib/dates";
import { listedProperties } from "@/lib/server/booking";
import { emailEnabled } from "@/lib/server/mailer";
import { bookingPayments } from "@/lib/server/payments";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[70vh] max-w-6xl px-4" />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection();
  const { settings, properties } = await listedProperties();
  const w = settings.website;
  const pay = bookingPayments(w);
  const cities = [...new Set(properties.map((p) => p.city).filter(Boolean))];

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-12 sm:px-6 md:pt-16">
        <h1 className="site-display site-rise max-w-4xl text-[clamp(2.8rem,7.5vw,6.2rem)] leading-[0.95] font-semibold text-site-ink">
          {w.tagline}
        </h1>
        <p className="site-rise mt-6 max-w-xl text-lg leading-relaxed text-site-muted [animation-delay:120ms]">{w.intro}</p>
      </section>

      <HomesBrowser
        today={today()}
        currency={settings.currency}
        locale={settings.locale}
        bookingOpen={w.enabled}
        homes={properties.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          city: p.city,
          type: p.type,
          color: p.color,
          photos: p.photos.slice(0, 1),
          headline: p.headline ?? "",
          amenities: p.amenities,
          bedrooms: p.bedrooms,
          maxGuests: p.maxGuests,
          nightlyRate: p.nightlyRate,
          minNights: p.minNights,
        }))}
      />

      <section className="mx-auto mt-24 max-w-6xl px-4 sm:px-6">
        <h2 className="site-display text-4xl font-semibold">How booking works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {[
            ["Pick your dates", "Every calendar shows live availability, so what you see is what you can book."],
            pay.card && pay.manual
              ? ["Pay by card or mobile money", "Visa or Mastercard on Pesapal's secure page, or our Lipa Namba or bank account. Your dates are held while you pay."]
              : pay.manual
                ? ["Pay by mobile money or bank", "Use our Lipa Namba or bank account. Your dates are held while you pay, and we confirm as soon as your payment arrives."]
                : ["Pay by card", "Visa or Mastercard on Pesapal's secure payment page. Your dates are held while you pay."],
            [
              "Get your arrival details",
              emailEnabled()
                ? "Your confirmation, with directions and check-in instructions, arrives by email as soon as your payment is confirmed."
                : "Your booking page shows your confirmation, directions and check-in instructions as soon as your payment is confirmed.",
            ],
          ].map(([t, b], i) => (
            <li key={t} className="border-t-2 border-site-ink pt-4">
              <span className="site-display text-5xl font-semibold text-site-pine">{i + 1}</span>
              <p className="mt-2 text-lg font-semibold">{t}</p>
              <p className="mt-1 leading-relaxed text-site-muted">{b}</p>
            </li>
          ))}
        </ol>
        {cities.length > 0 && (
          <p className="mt-12 max-w-2xl text-site-muted">
            Homes in {cities.length > 1 ? `${cities.slice(0, -1).join(", ")} and ${cities.at(-1)}` : cities[0]}. Booking direct means
            no platform fees and a host you can call.
          </p>
        )}
      </section>
    </>
  );
}

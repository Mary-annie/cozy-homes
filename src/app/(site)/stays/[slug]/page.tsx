import { ArrowLeft, Bath, BedDouble, Check, MapPin, Users } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gallery } from "@/components/site/Gallery";
import { PropertyImage } from "@/components/site/HomeArt";
import { StayBooking } from "@/components/site/StayBooking";
import { today } from "@/lib/dates";
import { HOLD_COOKIE, parseHoldCookie, propertyBySlug } from "@/lib/server/booking";
import { bookingPayments } from "@/lib/server/payments";

export default function StayPage({ params, searchParams }: PageProps<"/stays/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[80vh] max-w-6xl px-4" />}>
      <Stay params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Stay({ params, searchParams }: PageProps<"/stays/[slug]">) {
  await connection();
  const { slug } = await params;
  const sp = await searchParams;
  const hold = parseHoldCookie((await cookies()).get(HOLD_COOKIE)?.value);
  const found = await propertyBySlug(slug, hold);

  if (!found) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <h1 className="site-display text-5xl font-semibold">We couldn&apos;t find that home</h1>
        <p className="mt-4 text-site-muted">It may have been renamed or is no longer listed.</p>
        <Link href="/#homes" className="mt-8 inline-block rounded-xl bg-site-pine px-5 py-3 font-semibold text-white">
          See all homes
        </Link>
      </div>
    );
  }

  const { property: p, settings, ranges } = found;
  const photos = p.photos.length ? p.photos : [];
  const pay = bookingPayments(settings.website);

  return (
    <article className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:pb-0">
      <Link href="/#homes" className="inline-flex items-center gap-1.5 text-sm text-site-muted hover:text-site-ink">
        <ArrowLeft className="size-4" /> All homes
      </Link>

      <header className="mt-6 max-w-3xl">
        <h1 className="site-display text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.98] font-semibold">{p.name}</h1>
        {p.headline && <p className="mt-4 text-xl leading-relaxed text-site-muted">{p.headline}</p>}
        <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-site-muted">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4" /> {p.city}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BedDouble className="size-4" /> {p.bedrooms} bedroom{p.bedrooms === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Bath className="size-4" /> {p.bathrooms} bathroom{p.bathrooms === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4" /> Sleeps {p.maxGuests}
          </span>
        </p>
      </header>

      {photos.length ? (
        <Gallery photos={photos} name={p.name} />
      ) : (
        <div className="mt-8 overflow-hidden rounded-[28px]">
          <PropertyImage property={p} wide className="aspect-[16/10] w-full md:aspect-[12/5]" />
        </div>
      )}

      <StayBooking
        property={{
          id: p.id,
          slug: p.slug,
          name: p.name,
          nightlyRate: p.nightlyRate,
          cleaningFee: p.cleaningFee,
          maxGuests: p.maxGuests,
          minNights: p.minNights,
        }}
        ranges={ranges}
        today={today()}
        currency={settings.currency}
        locale={settings.locale}
        bookingOpen={settings.website.enabled && pay.open}
        closedReason={!settings.website.enabled ? "Online booking is paused. Please contact us to check these dates." : pay.reason}
        initial={{ checkIn: pick(sp.checkIn), checkOut: pick(sp.checkOut), guests: Number(pick(sp.guests)) || 2 }}
      >
        {p.description && (
          <section>
            <h2 className="site-display text-3xl font-semibold">About this home</h2>
            <div className="mt-4 max-w-2xl space-y-4 text-lg leading-[1.7] text-site-ink/85">
              {p.description.split(/\n\s*\n/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </section>
        )}

        {p.amenities.length > 0 && (
          <section>
            <h2 className="site-display text-3xl font-semibold">What&apos;s here</h2>
            <ul className="mt-5 grid max-w-2xl gap-x-8 gap-y-3 sm:grid-cols-2">
              {p.amenities.map((a) => (
                <li key={a} className="flex items-center gap-3">
                  <Check className="size-4 shrink-0 text-site-pine" /> {a}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="grid max-w-2xl gap-8 sm:grid-cols-2">
          <div>
            <h2 className="text-lg font-semibold">Check-in and check-out</h2>
            <p className="mt-2 leading-relaxed text-site-muted">
              Check in from {settings.defaultCheckInTime}. Check out by {settings.defaultCheckOutTime}.
              {p.minNights > 1 ? ` Minimum stay ${p.minNights} nights.` : ""}
            </p>
          </div>
          {p.houseRules && (
            <div>
              <h2 className="text-lg font-semibold">House rules</h2>
              <p className="mt-2 leading-relaxed whitespace-pre-line text-site-muted">{p.houseRules}</p>
            </div>
          )}
          <div className="sm:col-span-2">
            <h2 className="text-lg font-semibold">Cancellations</h2>
            <p className="mt-2 leading-relaxed text-site-muted">{settings.website.cancellationPolicy}</p>
          </div>
        </section>
      </StayBooking>
    </article>
  );
}

"use client";

import { Download, ExternalLink, Printer } from "lucide-react";
import { toPng } from "html-to-image";
import { useRef, useState } from "react";
import { portalPage } from "@/components/portal-page";
import { QrImage } from "@/components/QrImage";
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { useStore } from "@/lib/store";
import type { Property, Settings } from "@/lib/types";

const SITE_KEY = "cozy-homes:site-url";

interface Fields {
  checkIn: string;
  checkOut: string;
  arrival: string;
  rules: string;
  contact: string;
}

/** What the card starts with, taken from the property and the website settings. */
function defaults(p: Property, s: Settings): Fields {
  const w = s.website;
  return {
    checkIn: s.defaultCheckInTime,
    checkOut: s.defaultCheckOutTime,
    arrival: p.arrivalInfo ?? "",
    rules: p.houseRules ?? "",
    contact: [w.whatsapp && `WhatsApp ${w.whatsapp}`, w.contactPhone && `Call ${w.contactPhone}`].filter(Boolean).join(" / "),
  };
}

/** The text a guest sees when they scan the check-in QR. Works without internet. */
function checkinText(p: Property, f: Fields): string {
  const rules = f.rules
    .split("\n")
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => `- ${r}`)
    .join("\n");
  return [
    p.name,
    `Check-in: ${f.checkIn}\nCheck-out: ${f.checkOut}`,
    f.arrival.trim(),
    rules && `House rules:\n${rules}`,
    f.contact.trim(),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function WelcomeCardsPage() {
  const { data, scopedProperties } = useStore();
  const homes = data.properties;
  const [pid, setPid] = useState(() => (scopedProperties[0] ?? homes[0])?.id ?? "");
  const [drafts, setDrafts] = useState<Record<string, Partial<Fields>>>({});
  const [site, setSite] = useState(() => {
    try {
      return window.localStorage.getItem(SITE_KEY) || window.location.origin;
    } catch {
      return window.location.origin;
    }
  });
  const cardRef = useRef<HTMLDivElement>(null);

  const p = homes.find((h) => h.id === pid) ?? homes[0];
  if (!p) {
    return (
      <div>
        <PageHeader title="Welcome cards" />
        <Card padded={false}>
          <EmptyState title="Add a property first" body="Welcome cards use your property's house rules and arrival details." />
        </Card>
      </div>
    );
  }

  const f: Fields = { ...defaults(p, data.settings), ...drafts[p.id] };
  const set = (k: keyof Fields) => (v: string) => setDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], [k]: v } }));
  const base = site.trim().replace(/\/+$/, "");
  const feedbackUrl = `${base}/feedback/${p.slug}`;
  const onLocalhost = /localhost|127\.0\.0\.1|\[::1\]/.test(base);

  const downloadPng = async () => {
    if (!cardRef.current) return;
    const url = await toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
    const a = document.createElement("a");
    a.href = url;
    a.download = `welcome-card-${p.slug}.png`;
    a.click();
  };

  return (
    <div>
      {/* A5 landscape pages when printing the card (only while this page is open) */}
      <style>{"@media print{@page{size:A5 landscape;margin:8mm}}"}</style>
      <PageHeader
        title="Welcome cards"
        subtitle="Print one card per home and write each guest's name on the line."
        actions={
          <>
            <Button variant="secondary" onClick={downloadPng}>
              <Download className="size-4" /> Download PNG
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" /> Print or save as PDF
            </Button>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card title="Card details" className="no-print self-start">
          <div className="space-y-3">
            <Field label="Home">
              {(id) => (
                <Select id={id} value={p.id} onChange={(e) => setPid(e.target.value)}>
                  {homes.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Check-in time">{(id) => <Input id={id} value={f.checkIn} onChange={(e) => set("checkIn")(e.target.value)} />}</Field>
              <Field label="Check-out time">{(id) => <Input id={id} value={f.checkOut} onChange={(e) => set("checkOut")(e.target.value)} />}</Field>
            </div>
            <Field label="Arrival details" hint="Key box, Wi-Fi, directions. Starts from the property's arrival info.">
              {(id) => <Textarea id={id} rows={4} value={f.arrival} onChange={(e) => set("arrival")(e.target.value)} />}
            </Field>
            <Field label="House rules (one per line)">
              {(id) => <Textarea id={id} rows={4} value={f.rules} onChange={(e) => set("rules")(e.target.value)} />}
            </Field>
            <Field label="Contact line">{(id) => <Input id={id} value={f.contact} onChange={(e) => set("contact")(e.target.value)} />}</Field>
            <Field
              label="Website address for the feedback link"
              hint={
                onLocalhost ? (
                  <span className="text-red-700">Guests&apos; phones can&apos;t open localhost. Enter your live website address before printing.</span>
                ) : (
                  "Where your booking website is online."
                )
              }
            >
              {(id) => (
                <Input
                  id={id}
                  value={site}
                  onChange={(e) => {
                    setSite(e.target.value);
                    try {
                      window.localStorage.setItem(SITE_KEY, e.target.value);
                    } catch {
                      /* ignore */
                    }
                  }}
                />
              )}
            </Field>
            <a
              href={`/feedback/${p.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-brand-700 underline underline-offset-4"
            >
              Open the feedback page <ExternalLink className="size-3.5" />
            </a>
          </div>
        </Card>

        <div className="min-w-0 overflow-x-auto print:overflow-visible">
          <div
            ref={cardRef}
            className="mx-auto grid aspect-[3/2] w-full min-w-[520px] max-w-[640px] grid-cols-[1.3fr_1fr] gap-5 rounded-md border-[3px] border-double border-[#b8913a] bg-[#f6f1df] p-7 text-[#2e3322] print:h-[132mm] print:max-w-none print:min-w-0 print:aspect-auto [-webkit-print-color-adjust:exact] [print-color-adjust:exact]"
          >
            <div className="flex flex-col">
              <h2 className="font-display text-[40px] leading-none font-bold text-[#4a5a2a]">Welcome,</h2>
              <div className="mt-2 mb-3 h-[52px] border-b-2 border-[#4a5a2a]" aria-label="Write the guest's name here" />
              <p className="font-display text-base font-semibold text-[#8a6b22] italic">to {p.name}.</p>
              <p className="mt-1 text-[13px]">{data.settings.website.tagline}</p>
              <p className="mt-4 text-[13px]">Scan the first code for check-in details, house rules and Wi-Fi.</p>
              {f.contact && <p className="mt-auto text-[13px] font-medium">{f.contact}</p>}
            </div>
            <div className="grid content-center justify-items-center gap-3.5">
              <figure className="text-center">
                <div className="border border-[#d9d3bd] bg-white p-1">
                  <QrImage value={checkinText(p, f)} size={118} label="Check-in details QR code" />
                </div>
                <figcaption className="mt-1 text-[13px] font-bold text-[#4a5a2a]">Check-in details</figcaption>
              </figure>
              <figure className="text-center">
                <div className="border border-[#d9d3bd] bg-white p-1">
                  <QrImage value={feedbackUrl} size={118} label="Feedback QR code" />
                </div>
                <figcaption className="mt-1 text-[13px] font-bold text-[#4a5a2a]">Tell us about your stay</figcaption>
              </figure>
            </div>
          </div>
          <p className="no-print mt-3 text-center text-xs text-stone-500">Feedback link: {feedbackUrl}</p>
        </div>
      </div>
    </div>
  );
}

export default portalPage(WelcomeCardsPage);

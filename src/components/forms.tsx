"use client";

import { ImagePlus, TriangleAlert, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { addDays, prettyDate, today } from "@/lib/dates";
import { PROPERTY_COLORS } from "@/lib/labels";
import { bookingGross, findConflict, nights } from "@/lib/metrics";
import { newId, useStore } from "@/lib/store";
import {
  BOOKING_CHANNELS,
  BOOKING_STATUSES,
  EXPENSE_CATEGORIES,
  INVENTORY_CATEGORIES,
  type Booking,
  type Expense,
  type InventoryItem,
  type Property,
} from "@/lib/types";
import { bookingStatusMeta } from "@/lib/labels";
import { slugify } from "@/lib/normalize";
import { Button, Field, Input, Modal, Segmented, Select, Textarea, cn } from "./ui";

const num = (v: string) => (v === "" ? 0 : Number(v));

function DeleteButton({ onDelete, what }: { onDelete: () => void; what: string }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <div className="mr-auto flex items-center gap-2 text-sm">
      <span className="text-stone-600">Delete this {what}?</span>
      <Button size="sm" variant="danger" onClick={onDelete}>
        Delete
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
        Keep
      </Button>
    </div>
  ) : (
    <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirm(true)}>
      <Trash2 className="size-4" /> Delete
    </Button>
  );
}

/* ====================================================================== */
/* Booking                                                                 */
/* ====================================================================== */
export function BookingForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: Partial<Booking> | null;
  onClose: () => void;
  onSaved?: (b: Booking) => void;
}) {
  const { data, upsert, remove, money, propertyFilter } = useStore();
  const isNew = !initial?.id;
  const firstProp =
    data.properties.find((p) => p.id === (initial?.propertyId ?? propertyFilter)) ??
    data.properties.find((p) => p.status === "active") ??
    data.properties[0];

  const [b, setB] = useState<Booking>(() => {
    const checkIn = initial?.checkIn ?? today();
    return {
      id: initial?.id ?? newId("b"),
      propertyId: firstProp?.id ?? "",
      guestName: "",
      guestPhone: "",
      guestEmail: "",
      guests: 2,
      channel: "Direct",
      checkIn,
      checkOut: addDays(checkIn, 2),
      checkInTime: data.settings.defaultCheckInTime,
      checkOutTime: data.settings.defaultCheckOutTime,
      nightlyRate: firstProp?.nightlyRate ?? 0,
      cleaningFee: firstProp?.cleaningFee ?? 0,
      platformFee: 0,
      amountPaid: 0,
      status: "confirmed",
      notes: "",
      ...initial,
    } as Booking;
  });
  const set = <K extends keyof Booking>(k: K, v: Booking[K]) => setB((x) => ({ ...x, [k]: v }));

  const n = nights(b);
  const gross = bookingGross(b);
  const conflict = findConflict(data.bookings, b);
  const valid = b.propertyId && b.guestName.trim() && n > 0 && (!conflict || b.status === "cancelled");

  const onProperty = (id: string) => {
    const p = data.properties.find((x) => x.id === id);
    setB((x) => ({
      ...x,
      propertyId: id,
      nightlyRate: isNew && p ? p.nightlyRate : x.nightlyRate,
      cleaningFee: isNew && p ? p.cleaningFee : x.cleaningFee,
    }));
  };

  if (!data.properties.length)
    return (
      <Modal open onClose={onClose} title="New booking">
        <p className="text-sm text-stone-600">Add a property first, then you can take bookings for it.</p>
      </Modal>
    );

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={isNew ? "New booking" : `Booking · ${b.guestName || "Guest"}`}
      footer={
        <>
          {!isNew && (
            <DeleteButton
              what="booking"
              onDelete={() => {
                remove("bookings", b.id);
                onClose();
              }}
            />
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              const saved = { ...b, guestName: b.guestName.trim() };
              upsert("bookings", saved);
              onSaved?.(saved);
              onClose();
            }}
          >
            {isNew ? "Create booking" : "Save changes"}
          </Button>
        </>
      }
    >
      {b.payment && <WebsitePaymentInfo b={b} onDone={onClose} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Property" className="sm:col-span-2">
          {(id) => (
            <Select id={id} value={b.propertyId} onChange={(e) => onProperty(e.target.value)}>
              {data.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.status === "inactive" ? " (inactive)" : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Guest name">
          {(id) => <Input id={id} value={b.guestName} onChange={(e) => set("guestName", e.target.value)} placeholder="Full name" autoFocus />}
        </Field>
        <Field label="Number of guests">
          {(id) => <Input id={id} type="number" min={1} value={b.guests} onChange={(e) => set("guests", num(e.target.value))} />}
        </Field>
        <Field label="Phone">
          {(id) => <Input id={id} value={b.guestPhone ?? ""} onChange={(e) => set("guestPhone", e.target.value)} placeholder="+255 …" />}
        </Field>
        <Field label="Email">
          {(id) => <Input id={id} type="email" value={b.guestEmail ?? ""} onChange={(e) => set("guestEmail", e.target.value)} />}
        </Field>

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Field label="Check-in date">
            {(id) => (
              <Input
                id={id}
                type="date"
                value={b.checkIn}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setB((x) => ({ ...x, checkIn: v, checkOut: nights({ checkIn: v, checkOut: x.checkOut }) > 0 ? x.checkOut : addDays(v, 1) }));
                }}
              />
            )}
          </Field>
          <Field label="Time">
            {(id) => <Input id={id} type="time" value={b.checkInTime} onChange={(e) => set("checkInTime", e.target.value)} />}
          </Field>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Field label="Check-out date">
            {(id) => <Input id={id} type="date" min={addDays(b.checkIn, 1)} value={b.checkOut} onChange={(e) => e.target.value && set("checkOut", e.target.value)} />}
          </Field>
          <Field label="Time">
            {(id) => <Input id={id} type="time" value={b.checkOutTime} onChange={(e) => set("checkOutTime", e.target.value)} />}
          </Field>
        </div>

        {conflict && b.status !== "cancelled" && (
          <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:col-span-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <p>
              These dates overlap <b>{conflict.guestName}</b> ({prettyDate(conflict.checkIn)} → {prettyDate(conflict.checkOut)}). Change the dates or property to save.
            </p>
          </div>
        )}

        <Field label="Channel">
          {(id) => (
            <Select id={id} value={b.channel} onChange={(e) => set("channel", e.target.value as Booking["channel"])}>
              {BOOKING_CHANNELS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {(id) => (
            <Select id={id} value={b.status} onChange={(e) => set("status", e.target.value as Booking["status"])}>
              {BOOKING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {bookingStatusMeta[s].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={`Nightly rate (${data.settings.currency})`}>
          {(id) => <Input id={id} type="number" min={0} value={b.nightlyRate} onChange={(e) => set("nightlyRate", num(e.target.value))} />}
        </Field>
        <Field label={`Cleaning fee (${data.settings.currency})`}>
          {(id) => <Input id={id} type="number" min={0} value={b.cleaningFee} onChange={(e) => set("cleaningFee", num(e.target.value))} />}
        </Field>
        <Field label="Platform commission" hint="Fee the channel deducts from your payout">
          {(id) => <Input id={id} type="number" min={0} value={b.platformFee} onChange={(e) => set("platformFee", num(e.target.value))} />}
        </Field>
        <Field label="Amount received">
          {(id) => (
            <div className="flex gap-2">
              <Input id={id} type="number" min={0} value={b.amountPaid} onChange={(e) => set("amountPaid", num(e.target.value))} />
              <Button variant="secondary" onClick={() => set("amountPaid", gross)} className="shrink-0">
                Paid in full
              </Button>
            </div>
          )}
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          {(id) => <Textarea id={id} value={b.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="Arrival details, special requests…" />}
        </Field>
      </div>

      <dl className="tnum mt-5 grid grid-cols-2 gap-3 rounded-xl bg-stone-50 p-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-stone-500">Nights</dt>
          <dd className="font-semibold">{n}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Total charged</dt>
          <dd className="font-semibold">{money(gross)}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Your payout</dt>
          <dd className="font-semibold">{money(gross - b.platformFee)}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Balance due</dt>
          <dd className={cn("font-semibold", gross - b.amountPaid > 0 ? "text-clay-600" : "text-brand-700")}>
            {money(Math.max(0, gross - b.amountPaid))}
          </dd>
        </div>
      </dl>
    </Modal>
  );
}

function WebsitePaymentInfo({ b, onDone }: { b: Booking; onDone: () => void }) {
  const { money, refresh } = useStore();
  const p = b.payment!;
  const manual = p.provider === "manual";
  const reported = manual && Boolean(p.reportedAt) && p.status === "pending";
  const [busy, setBusy] = useState<"paid" | "not-received" | null>(null);
  const [confirmReject, setConfirmReject] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tone =
    p.status === "paid"
      ? "border-brand-200 bg-brand-50 text-brand-900"
      : p.status === "failed" || reported
        ? reported
          ? "border-amber-300 bg-amber-50 text-amber-950"
          : "border-red-200 bg-red-50 text-red-900"
        : "border-stone-200 bg-stone-50 text-stone-700";
  const label = manual
    ? p.status !== "paid" && p.issue === "clash"
      ? "Guest says they paid, but the dates were booked by someone else: check it, then move or refund"
      : {
          paid: "Paid by Lipa Namba / bank transfer",
          pending: reported ? "Guest says they've paid: check it arrived" : "Waiting for Lipa Namba / bank payment",
          failed: "Payment not received – dates released",
          expired: "Not paid – hold released",
          refunded: "Refunded",
        }[p.status]
    : {
        paid: "Paid online",
        pending: "Waiting for card payment",
        failed: "Card payment failed",
        expired: "Not paid – hold released",
        refunded: "Refunded",
      }[p.status];

  // Goes through the server (not the form's Save), so the guest is confirmed, emailed and the
  // calendar checked exactly as for a card payment. Closes the form so a stale copy isn't saved over it.
  const act = async (action: "paid" | "not-received") => {
    setBusy(action);
    setError(null);
    const r = await fetch("/api/admin/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: b.id, action }),
    }).catch(() => null);
    const body = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) {
      setBusy(null);
      setError(body.error ?? "Couldn't reach the server. Try again.");
      return;
    }
    await refresh();
    onDone();
  };

  return (
    <div className={cn("mb-5 rounded-xl border p-4 text-sm", tone)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {label}
          {p.provider === "test" && <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">Test payment</span>}
        </p>
        <p className="tnum font-semibold">{money(p.amount)}</p>
      </div>
      <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
        <div>
          <dt className="inline opacity-70">Website reference: </dt>
          <dd className="inline font-medium">{b.reference}</dd>
        </div>
        {b.createdAt && (
          <div>
            <dt className="inline opacity-70">Booked: </dt>
            <dd className="inline">{new Date(b.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd>
          </div>
        )}
        {p.guestCode && (
          <div>
            <dt className="inline opacity-70">Guest&apos;s transaction code: </dt>
            <dd className="tnum inline font-semibold">{p.guestCode}</dd>
          </div>
        )}
        {p.guestPaidFrom && (
          <div>
            <dt className="inline opacity-70">Paid from: </dt>
            <dd className="inline">{p.guestPaidFrom}</dd>
          </div>
        )}
        {p.reportedAt && (
          <div>
            <dt className="inline opacity-70">Reported: </dt>
            <dd className="inline">{new Date(p.reportedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</dd>
          </div>
        )}
        {!manual && p.method && (
          <div>
            <dt className="inline opacity-70">Card: </dt>
            <dd className="inline">{p.method}</dd>
          </div>
        )}
        {!manual && p.confirmationCode && (
          <div>
            <dt className="inline opacity-70">Payment code: </dt>
            <dd className="inline">{p.confirmationCode}</dd>
          </div>
        )}
        {b.guestCountry && (
          <div>
            <dt className="inline opacity-70">Guest country: </dt>
            <dd className="inline">{b.guestCountry}</dd>
          </div>
        )}
        {p.status === "pending" && (b.holdExpiresAt || reported) && (
          <div>
            <dt className="inline opacity-70">Dates held until: </dt>
            <dd className="inline">
              {reported || !b.holdExpiresAt
                ? "you decide"
                : new Date(b.holdExpiresAt).toLocaleString("en-GB", manual ? { dateStyle: "medium", timeStyle: "short" } : { timeStyle: "short" })}
            </dd>
          </div>
        )}
      </dl>

      {manual && p.status !== "paid" && p.status !== "refunded" && (
        <div className="mt-3 border-t border-current/10 pt-3">
          <p className="text-xs opacity-80">
            {reported
              ? "Check your M-Pesa / Mixx / Airtel or bank statement for this amount and code. "
              : "When the money arrives in your Lipa Namba or bank account, mark it paid. "}
            Marking it paid confirms the booking and shows the guest their arrival details.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!!busy} onClick={() => act("paid")}>
              {busy === "paid" ? "Confirming…" : "Mark as paid"}
            </Button>
            {p.status === "pending" &&
              (confirmReject ? (
                <>
                  <Button size="sm" variant="danger" disabled={!!busy} onClick={() => act("not-received")}>
                    {busy === "not-received" ? "Releasing…" : "Yes, release the dates"}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setConfirmReject(false)}>
                    Keep holding
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => setConfirmReject(true)}>
                  Not received
                </Button>
              ))}
          </div>
          {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
        </div>
      )}
      {p.status === "paid" && (
        <p className="mt-2 text-xs opacity-80">
          {manual
            ? "To refund, send the money back from your Lipa Namba or bank account, then set this booking to Cancelled here."
            : "Refunds are made from your Pesapal dashboard. Then set this booking to Cancelled here."}
        </p>
      )}
    </div>
  );
}

/* ====================================================================== */
/* Property                                                                */
/* ====================================================================== */
export function PropertyForm({ initial, onClose }: { initial: Property | null; onClose: () => void }) {
  const { data, upsert, remove } = useStore();
  const isNew = !initial;
  const [p, setP] = useState<Property>(
    () =>
      initial ?? {
        id: newId("p"),
        name: "",
        address: "",
        city: "",
        type: "Apartment",
        bedrooms: 1,
        bathrooms: 1,
        maxGuests: 2,
        nightlyRate: 0,
        cleaningFee: 0,
        color: PROPERTY_COLORS[data.properties.length % PROPERTY_COLORS.length],
        status: "active",
        notes: "",
        listed: true,
        slug: "",
        headline: "",
        description: "",
        amenities: [],
        photos: [],
        minNights: 1,
        houseRules: "",
        arrivalInfo: "",
      },
  );
  const set = <K extends keyof Property>(k: K, v: Property[K]) => setP((x) => ({ ...x, [k]: v }));
  const [tab, setTab] = useState<"details" | "website">("details");
  const [amenityText, setAmenityText] = useState(() => p.amenities.join(", "));

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={isNew ? "Add property" : `Edit · ${initial?.name}`}
      footer={
        <>
          {!isNew && (
            <DeleteButton
              what="property and all its bookings, inventory and bills"
              onDelete={() => {
                remove("properties", p.id);
                onClose();
              }}
            />
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!p.name.trim()}
            onClick={() => {
              upsert("properties", {
                ...p,
                name: p.name.trim(),
                slug: slugify(p.slug || p.name),
                amenities: amenityText.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 30),
              });
              onClose();
            }}
          >
            {isNew ? "Add property" : "Save changes"}
          </Button>
        </>
      }
    >
      <div className="mb-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "details", label: "Details" },
            { value: "website", label: "Website listing" },
          ]}
        />
      </div>
      {tab === "website" ? (
        <WebsiteFields p={p} set={set} amenityText={amenityText} setAmenityText={setAmenityText} />
      ) : (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Property name" className="sm:col-span-2">
          {(id) => <Input id={id} value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Ocean View Apartment" autoFocus />}
        </Field>
        <Field label="Address">
          {(id) => <Input id={id} value={p.address} onChange={(e) => set("address", e.target.value)} />}
        </Field>
        <Field label="City">
          {(id) => <Input id={id} value={p.city} onChange={(e) => set("city", e.target.value)} />}
        </Field>
        <Field label="Type">
          {(id) => (
            <Select id={id} value={p.type} onChange={(e) => set("type", e.target.value as Property["type"])}>
              {["Apartment", "House", "Villa", "Studio", "Cottage", "Room"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {(id) => (
            <Select id={id} value={p.status} onChange={(e) => set("status", e.target.value as Property["status"])}>
              <option value="active">Active – accepting bookings</option>
              <option value="inactive">Inactive – not listed</option>
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-3 gap-2 sm:col-span-2">
          <Field label="Bedrooms">
            {(id) => <Input id={id} type="number" min={0} value={p.bedrooms} onChange={(e) => set("bedrooms", num(e.target.value))} />}
          </Field>
          <Field label="Bathrooms">
            {(id) => <Input id={id} type="number" min={0} value={p.bathrooms} onChange={(e) => set("bathrooms", num(e.target.value))} />}
          </Field>
          <Field label="Max guests">
            {(id) => <Input id={id} type="number" min={1} value={p.maxGuests} onChange={(e) => set("maxGuests", num(e.target.value))} />}
          </Field>
        </div>
        <Field label={`Base nightly rate (${data.settings.currency})`}>
          {(id) => <Input id={id} type="number" min={0} value={p.nightlyRate} onChange={(e) => set("nightlyRate", num(e.target.value))} />}
        </Field>
        <Field label={`Cleaning fee (${data.settings.currency})`}>
          {(id) => <Input id={id} type="number" min={0} value={p.cleaningFee} onChange={(e) => set("cleaningFee", num(e.target.value))} />}
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-medium text-stone-600">Calendar colour</p>
          <div className="flex flex-wrap gap-2">
            {PROPERTY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                onClick={() => set("color", c)}
                className={cn("size-8 rounded-full ring-offset-2 transition", p.color === c && "ring-2 ring-stone-900")}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <Field label="Private notes (only you see these)" className="sm:col-span-2">
          {(id) => <Textarea id={id} value={p.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />}
        </Field>
      </div>
      )}
    </Modal>
  );
}

function WebsiteFields({
  p,
  set,
  amenityText,
  setAmenityText,
}: {
  p: Property;
  set: <K extends keyof Property>(k: K, v: Property[K]) => void;
  amenityText: string;
  setAmenityText: (s: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList) => {
    setUploading(true);
    setUploadError(null);
    const urls: string[] = [];
    for (const f of Array.from(files).slice(0, 12)) {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/admin/upload", { method: "POST", body: fd }).catch(() => null);
      const body = r ? await r.json().catch(() => ({})) : {};
      if (r?.ok && body.url) urls.push(body.url);
      else setUploadError(body.error ?? `Couldn't upload ${f.name}.`);
    }
    set("photos", [...p.photos, ...urls]);
    setUploading(false);
  };

  const move = (i: number, d: number) => {
    const next = [...p.photos];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set("photos", next);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="flex items-start gap-3 rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm sm:col-span-2">
        <input type="checkbox" className="mt-0.5 accent-brand-700" checked={p.listed} onChange={(e) => set("listed", e.target.checked)} />
        <span>
          <span className="font-medium text-stone-800">Show this home on the booking website</span>
          <span className="block text-xs text-stone-500">
            Guests can see it and book available dates. {p.status === "inactive" && "It's marked inactive, so it stays hidden until you make it active."}
          </span>
        </span>
      </label>

      <div className="sm:col-span-2">
        <p className="mb-1 text-xs font-medium text-stone-600">Photos</p>
        <div className="flex flex-wrap gap-2">
          {p.photos.map((src, i) => (
            <div key={src + i} className="group relative size-24 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-full object-cover" />
              {i === 0 && <span className="absolute top-1 left-1 rounded bg-white/90 px-1 text-[10px] font-medium">Cover</span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                <button type="button" className="px-1 text-xs text-white" onClick={() => move(i, -1)} aria-label="Move left">
                  ‹
                </button>
                <button type="button" className="px-1 text-xs text-white" onClick={() => set("photos", p.photos.filter((_, k) => k !== i))} aria-label="Remove photo">
                  Remove
                </button>
                <button type="button" className="px-1 text-xs text-white" onClick={() => move(i, 1)} aria-label="Move right">
                  ›
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex size-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-stone-300 text-xs text-stone-500 hover:border-stone-400 hover:bg-stone-50"
          >
            <ImagePlus className="size-5" />
            {uploading ? "Uploading…" : "Add photos"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) upload(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        <p className="mt-1 text-xs text-stone-500">JPG, PNG or WebP, up to 6 MB each. The first photo is the cover.</p>
        {uploadError && <p className="mt-1 text-xs text-red-700">{uploadError}</p>}
      </div>

      <Field label="Headline" className="sm:col-span-2" hint="One line under the name, e.g. “Two bedrooms above the beach”">
        {(id) => <Input id={id} value={p.headline ?? ""} maxLength={90} onChange={(e) => set("headline", e.target.value)} />}
      </Field>
      <Field label="Description" className="sm:col-span-2">
        {(id) => <Textarea id={id} rows={5} value={p.description ?? ""} onChange={(e) => set("description", e.target.value)} />}
      </Field>
      <Field label="Amenities" className="sm:col-span-2" hint="Separate with commas: Wi-Fi, Air conditioning, Pool…">
        {(id) => <Input id={id} value={amenityText} onChange={(e) => setAmenityText(e.target.value)} />}
      </Field>
      <Field label="Minimum nights">
        {(id) => <Input id={id} type="number" min={1} max={30} value={p.minNights} onChange={(e) => set("minNights", Math.max(1, num(e.target.value)))} />}
      </Field>
      <Field label="Web address" hint={`/stays/${slugify(p.slug || p.name || "your-home")}`}>
        {(id) => <Input id={id} value={p.slug} placeholder={slugify(p.name || "your-home")} onChange={(e) => set("slug", e.target.value)} />}
      </Field>
      <Field label="House rules" className="sm:col-span-2">
        {(id) => <Textarea id={id} value={p.houseRules ?? ""} onChange={(e) => set("houseRules", e.target.value)} />}
      </Field>
      <Field label="Arrival details" className="sm:col-span-2" hint="Shown to the guest only after they pay: directions, key pickup, Wi-Fi password…">
        {(id) => <Textarea id={id} value={p.arrivalInfo ?? ""} onChange={(e) => set("arrivalInfo", e.target.value)} />}
      </Field>
    </div>
  );
}

/* ====================================================================== */
/* Inventory                                                               */
/* ====================================================================== */
export function InventoryForm({
  initial,
  onClose,
}: {
  initial: Partial<InventoryItem> | null;
  onClose: () => void;
}) {
  const { data, upsert, remove, propertyFilter } = useStore();
  const isNew = !initial?.id;
  const [it, setIt] = useState<InventoryItem>(() => ({
    id: newId("i"),
    propertyId: propertyFilter !== "all" ? propertyFilter : (data.properties[0]?.id ?? ""),
    name: "",
    category: "Linen & Towels",
    quantity: 1,
    minQuantity: 1,
    unit: "pcs",
    unitCost: 0,
    condition: "good",
    lastChecked: today(),
    notes: "",
    ...initial,
  }));
  const set = <K extends keyof InventoryItem>(k: K, v: InventoryItem[K]) => setIt((x) => ({ ...x, [k]: v }));

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? "Add inventory item" : `Edit · ${it.name}`}
      footer={
        <>
          {!isNew && (
            <DeleteButton
              what="item"
              onDelete={() => {
                remove("inventory", it.id);
                onClose();
              }}
            />
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!it.name.trim() || !it.propertyId}
            onClick={() => {
              upsert("inventory", { ...it, name: it.name.trim() });
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Item name" className="sm:col-span-2">
          {(id) => <Input id={id} value={it.name} onChange={(e) => set("name", e.target.value)} autoFocus />}
        </Field>
        <Field label="Property">
          {(id) => (
            <Select id={id} value={it.propertyId} onChange={(e) => set("propertyId", e.target.value)}>
              {data.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Category">
          {(id) => (
            <Select id={id} value={it.category} onChange={(e) => set("category", e.target.value as InventoryItem["category"])}>
              {INVENTORY_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Quantity in stock">
          {(id) => <Input id={id} type="number" min={0} value={it.quantity} onChange={(e) => set("quantity", num(e.target.value))} />}
        </Field>
        <Field label="Minimum to keep" hint="Flagged for restock when stock drops below this">
          {(id) => <Input id={id} type="number" min={0} value={it.minQuantity} onChange={(e) => set("minQuantity", num(e.target.value))} />}
        </Field>
        <Field label="Unit">
          {(id) => <Input id={id} value={it.unit} onChange={(e) => set("unit", e.target.value)} placeholder="pcs, rolls, sets…" />}
        </Field>
        <Field label={`Unit cost (${data.settings.currency})`}>
          {(id) => <Input id={id} type="number" min={0} value={it.unitCost} onChange={(e) => set("unitCost", num(e.target.value))} />}
        </Field>
        <Field label="Condition">
          {(id) => (
            <Select id={id} value={it.condition} onChange={(e) => set("condition", e.target.value as InventoryItem["condition"])}>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="replace">Needs replacement</option>
            </Select>
          )}
        </Field>
        <Field label="Last checked">
          {(id) => <Input id={id} type="date" value={it.lastChecked} onChange={(e) => set("lastChecked", e.target.value)} />}
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          {(id) => <Textarea id={id} value={it.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />}
        </Field>
      </div>
    </Modal>
  );
}

/* ====================================================================== */
/* Expense (bill / service)                                                */
/* ====================================================================== */
export function ExpenseForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: Partial<Expense> | null;
  onClose: () => void;
  onSaved?: (e: Expense) => void;
}) {
  const { data, upsert, remove, propertyFilter } = useStore();
  const isNew = !initial?.id;
  const [x, setX] = useState<Expense>(() => ({
    id: newId("e"),
    propertyId: propertyFilter !== "all" ? propertyFilter : (data.properties[0]?.id ?? ""),
    kind: "bill",
    category: "Electricity",
    provider: "",
    description: "",
    amount: 0,
    dueDate: today(),
    paidDate: undefined,
    recurrence: "none",
    reference: "",
    ...initial,
  }));
  const set = <K extends keyof Expense>(k: K, v: Expense[K]) => setX((s) => ({ ...s, [k]: v }));

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? (x.kind === "bill" ? "Add bill" : "Add service") : `Edit · ${x.category}`}
      footer={
        <>
          {!isNew && (
            <DeleteButton
              what="record"
              onDelete={() => {
                remove("expenses", x.id);
                onClose();
              }}
            />
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!x.propertyId || x.amount <= 0}
            onClick={() => {
              upsert("expenses", x);
              onSaved?.(x);
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={x.kind} onChange={(e) => set("kind", e.target.value as Expense["kind"])}>
              <option value="bill">Bill (utility, tax, insurance…)</option>
              <option value="service">Service (cleaning, repairs…)</option>
            </Select>
          )}
        </Field>
        <Field label="Category">
          {(id) => (
            <Select id={id} value={x.category} onChange={(e) => set("category", e.target.value as Expense["category"])}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Property">
          {(id) => (
            <Select id={id} value={x.propertyId} onChange={(e) => set("propertyId", e.target.value)}>
              {data.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Provider / vendor">
          {(id) => <Input id={id} value={x.provider} onChange={(e) => set("provider", e.target.value)} />}
        </Field>
        <Field label={`Amount (${data.settings.currency})`}>
          {(id) => <Input id={id} type="number" min={0} value={x.amount} onChange={(e) => set("amount", num(e.target.value))} />}
        </Field>
        <Field label="Repeats">
          {(id) => (
            <Select id={id} value={x.recurrence} onChange={(e) => set("recurrence", e.target.value as Expense["recurrence"])}>
              <option value="none">One-off</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </Select>
          )}
        </Field>
        <Field label="Due date">
          {(id) => <Input id={id} type="date" value={x.dueDate} onChange={(e) => e.target.value && set("dueDate", e.target.value)} />}
        </Field>
        <Field label="Paid on" hint="Leave empty while unpaid">
          {(id) => (
            <div className="flex gap-2">
              <Input id={id} type="date" value={x.paidDate ?? ""} onChange={(e) => set("paidDate", e.target.value || undefined)} />
              {!x.paidDate && (
                <Button variant="secondary" className="shrink-0" onClick={() => set("paidDate", today())}>
                  Today
                </Button>
              )}
            </div>
          )}
        </Field>
        <Field label="Reference (account, meter, invoice no.)" className="sm:col-span-2">
          {(id) => <Input id={id} value={x.reference ?? ""} onChange={(e) => set("reference", e.target.value)} />}
        </Field>
        <Field label="Description" className="sm:col-span-2">
          {(id) => <Textarea id={id} value={x.description ?? ""} onChange={(e) => set("description", e.target.value)} />}
        </Field>
      </div>
    </Modal>
  );
}

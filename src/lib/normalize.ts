import { DATA_VERSION, DEFAULT_SETTINGS, DEFAULT_WEBSITE } from "./seed";
import type { AppData, ManualPaymentSettings, PaymentAccount, Property } from "./types";

/** Lipa Namba / bank settings with every field present and sane (also used for portal edits). */
export function normalizeManualPayments(input: Partial<ManualPaymentSettings> | null | undefined): ManualPaymentSettings {
  const d = DEFAULT_WEBSITE.manualPayments;
  const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
  const hours = Number(input?.holdHours);
  return {
    enabled: input?.enabled === true,
    holdHours: Number.isFinite(hours) && hours >= 1 ? Math.min(72, Math.round(hours)) : d.holdHours,
    note: str(input?.note, 600),
    accounts: (Array.isArray(input?.accounts) ? input.accounts : [])
      .filter((a): a is PaymentAccount => !!a && typeof a === "object" && typeof (a as PaymentAccount).id === "string")
      .slice(0, 8)
      .map((a) => ({
        id: a.id,
        kind: a.kind === "bank" ? "bank" : "mobile",
        label: str(a.label, 60),
        number: str(a.number, 40),
        name: str(a.name, 80),
        details: str(a.details, 300),
      })),
  };
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "home"
  );
}

/** Gives every property a unique slug (keeps existing ones when possible). */
export function uniqueSlugs(properties: Property[]): Property[] {
  const used = new Set<string>();
  return properties.map((p) => {
    const base = slugify(p.slug || p.name);
    let slug = base;
    let i = 2;
    while (used.has(slug)) slug = `${base}-${i++}`;
    used.add(slug);
    return slug === p.slug ? p : { ...p, slug };
  });
}

/**
 * Upgrades data from older versions / backups and fills any missing fields,
 * so the rest of the app can rely on the current shape.
 */
export function normalizeData(input: Partial<AppData> | null | undefined): AppData {
  const d = input ?? {};
  const settings = { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) };
  settings.website = { ...DEFAULT_WEBSITE, ...(d.settings?.website ?? {}) };
  settings.website.manualPayments = normalizeManualPayments(d.settings?.website?.manualPayments);

  const properties = uniqueSlugs(
    (d.properties ?? []).map((p) => ({
      ...p,
      listed: p.listed ?? p.status === "active",
      slug: p.slug ?? "",
      amenities: Array.isArray(p.amenities) ? p.amenities : [],
      photos: Array.isArray(p.photos) ? p.photos : [],
      minNights: p.minNights && p.minNights > 0 ? p.minNights : 1,
    })),
  );

  return {
    version: DATA_VERSION,
    settings,
    properties,
    bookings: (d.bookings ?? []).map((b) => ({ ...b, source: b.source ?? "portal" })),
    inventory: d.inventory ?? [],
    expenses: d.expenses ?? [],
    events: d.events ?? [],
    feedback: Array.isArray(d.feedback) ? d.feedback : [],
  };
}

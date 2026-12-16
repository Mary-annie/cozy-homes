import { addDays, addMonths, diffDays, parse, startOfMonth, today } from "./dates";
import { MY_HOMES } from "./homes";
import type {
  AppData,
  Booking,
  BookingChannel,
  Expense,
  ExpenseCategory,
  InventoryItem,
  Property,
  WebsiteSettings,
} from "./types";

export const DATA_VERSION = 2;

// Small deterministic PRNG so demo data is stable between reloads.
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const GUESTS = [
  "Amina Hassan", "James Carter", "Neema Mollel", "Lukas Weber", "Fatma Said",
  "Sophie Martin", "Baraka Kimaro", "Priya Nair", "Daniel Okafor", "Grace Mushi",
  "Tom Andersson", "Zawadi Mrema", "Carlos Ruiz", "Halima Juma", "Emily Clarke",
  "Joseph Massawe", "Aisha Bakari", "Marco Rossi", "Rehema Shayo", "Liam O'Brien",
  "Mariam Ally", "Kenji Tanaka", "Esther Nyerere", "Noah Fischer", "Salma Omari",
];

export function createSeedData(): AppData {
  const r = rng(42);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const t = today();

  const properties: Property[] = [
    {
      id: "p-ocean",
      name: "Ocean View Apartment",
      address: "Plot 14, Coastal Road",
      city: "Dar es Salaam",
      type: "Apartment",
      bedrooms: 2,
      bathrooms: 2,
      maxGuests: 4,
      nightlyRate: 150000,
      cleaningFee: 30000,
      color: "#0d9488",
      status: "active",
      notes: "Sea-facing balcony. Keys with building security.",
      listed: true,
      slug: "ocean-view-apartment",
      headline: "Two bedrooms above the Msasani shoreline",
      description:
        "Wake up to the Indian Ocean from a bright two-bedroom apartment on the coastal road. Both bedrooms have their own bathroom, the living room opens onto a wide sea-facing balcony, and the kitchen is fully equipped for longer stays. Beaches, cafés and the Slipway are a few minutes away.",
      amenities: ["Sea view", "Balcony", "Air conditioning", "Fast Wi-Fi", "Full kitchen", "Washing machine", "Secure parking", "24h security"],
      photos: [],
      minNights: 2,
      houseRules: "No smoking indoors. No parties. Quiet hours 22:00–07:00.",
      arrivalInfo: "Collect your keys from building security at the main gate — show your booking reference. Wi-Fi: OceanView / see card on the fridge.",
    },
    {
      id: "p-garden",
      name: "Garden Villa",
      address: "12 Acacia Lane",
      city: "Arusha",
      type: "Villa",
      bedrooms: 4,
      bathrooms: 3,
      maxGuests: 8,
      nightlyRate: 280000,
      cleaningFee: 50000,
      color: "#c2410c",
      status: "active",
      notes: "Gardener visits Tuesdays and Fridays.",
      listed: true,
      slug: "garden-villa",
      headline: "A four-bedroom family house in a walled garden",
      description:
        "A quiet villa set in a mature garden of jacaranda and avocado trees, twenty minutes from Arusha town and a good base for safaris to Tarangire and Ngorongoro. Four bedrooms sleep up to eight, with a large veranda for long breakfasts and evenings by the fire pit.",
      amenities: ["Private garden", "Veranda", "Fire pit", "Fast Wi-Fi", "Full kitchen", "Hot water", "Secure parking", "Night guard"],
      photos: [],
      minNights: 2,
      houseRules: "No smoking indoors. Children welcome. Please don't feed the garden monkeys.",
      arrivalInfo: "The night guard will open the gate and hand over keys. Call +255 700 000 000 when you are 15 minutes away.",
    },
    {
      id: "p-studio",
      name: "City Studio",
      address: "Unit 5B, Uhuru Street",
      city: "Dodoma",
      type: "Studio",
      bedrooms: 1,
      bathrooms: 1,
      maxGuests: 2,
      nightlyRate: 85000,
      cleaningFee: 15000,
      color: "#7c3aed",
      status: "active",
      notes: "Self check-in with lockbox (code changes monthly).",
      listed: true,
      slug: "city-studio",
      headline: "A compact studio a short walk from the city centre",
      description:
        "A practical, quiet studio for one or two people on business or passing through Dodoma. Self check-in, a proper desk and fast Wi-Fi, with restaurants and the bus terminal within walking distance.",
      amenities: ["Self check-in", "Work desk", "Fast Wi-Fi", "Kitchenette", "Air conditioning", "Hot water"],
      photos: [],
      minNights: 1,
      houseRules: "No smoking. Maximum two guests.",
      arrivalInfo: "Self check-in: the lockbox is to the left of door 5B. Your code is sent by WhatsApp on the morning of arrival.",
    },
  ];

  // ---- Bookings ---------------------------------------------------------
  const bookings: Booking[] = [];
  const windowStart = addMonths(startOfMonth(t), -12);
  const windowEnd = addDays(t, 50);
  const channelFee: Record<BookingChannel, number> = {
    Website: 0.035,
    Airbnb: 0.03,
    "Booking.com": 0.15,
    VRBO: 0.08,
    Direct: 0,
    Other: 0.05,
  };
  let n = 1;
  for (const p of properties) {
    let cursor = addDays(windowStart, Math.floor(r() * 4));
    while (parse(cursor) < parse(windowEnd)) {
      const len = 1 + Math.floor(r() * (p.type === "Villa" ? 7 : 5));
      const checkIn = cursor;
      const checkOut = addDays(checkIn, len);
      const channel = pick(["Airbnb", "Airbnb", "Booking.com", "Direct", "VRBO"] as const);
      const rate = Math.round((p.nightlyRate * (0.9 + r() * 0.25)) / 5000) * 5000;
      const gross = rate * len + p.cleaningFee;
      const cancelled = r() < 0.06;
      const isPast = parse(checkOut) <= parse(t);
      const isCurrent = parse(checkIn) <= parse(t) && parse(checkOut) > parse(t);
      const status: Booking["status"] = cancelled
        ? "cancelled"
        : isPast
          ? "checked-out"
          : isCurrent
            ? "checked-in"
            : r() < 0.2
              ? "pending"
              : "confirmed";
      const paid =
        status === "checked-out" || status === "checked-in"
          ? gross
          : status === "confirmed"
            ? Math.round((gross * (r() < 0.5 ? 0.5 : 1)) / 1000) * 1000
            : 0;
      bookings.push({
        id: `b-${n++}`,
        propertyId: p.id,
        guestName: pick(GUESTS),
        guestPhone: `+255 7${Math.floor(10 + r() * 89)} ${Math.floor(100 + r() * 899)} ${Math.floor(100 + r() * 899)}`,
        guests: 1 + Math.floor(r() * p.maxGuests),
        channel,
        checkIn,
        checkOut,
        checkInTime: "14:00",
        checkOutTime: "10:00",
        nightlyRate: rate,
        cleaningFee: p.cleaningFee,
        platformFee: Math.round(gross * channelFee[channel]),
        amountPaid: cancelled ? 0 : paid,
        status,
      });
      // gap until next booking (0–6 days), busier near today
      const gap = Math.floor(r() * (diffDays(checkOut, t) > 0 ? 4 : 7));
      cursor = addDays(checkOut, gap);
    }
  }

  // ---- Expenses (bills & services) ---------------------------------------
  const expenses: Expense[] = [];
  let e = 1;
  const monthly: {
    kind: Expense["kind"];
    category: ExpenseCategory;
    provider: string;
    base: Record<string, number>;
    day: number;
    variance: number;
  }[] = [
    { kind: "bill", category: "Electricity", provider: "TANESCO (LUKU)", base: { "p-ocean": 120000, "p-garden": 210000, "p-studio": 60000 }, day: 5, variance: 0.25 },
    { kind: "bill", category: "Water", provider: "Water Authority", base: { "p-ocean": 45000, "p-garden": 90000, "p-studio": 25000 }, day: 10, variance: 0.2 },
    { kind: "bill", category: "Internet", provider: "Fibre ISP", base: { "p-ocean": 95000, "p-garden": 95000, "p-studio": 65000 }, day: 1, variance: 0 },
    { kind: "service", category: "Cleaning", provider: "Sparkle Cleaners", base: { "p-ocean": 180000, "p-garden": 300000, "p-studio": 100000 }, day: 28, variance: 0.15 },
    { kind: "service", category: "Security", provider: "SafeGuard Ltd", base: { "p-ocean": 0, "p-garden": 150000, "p-studio": 0 }, day: 1, variance: 0 },
    { kind: "service", category: "Gardening", provider: "Green Thumb", base: { "p-ocean": 0, "p-garden": 80000, "p-studio": 0 }, day: 15, variance: 0 },
    { kind: "service", category: "Laundry", provider: "FreshPress Laundry", base: { "p-ocean": 60000, "p-garden": 110000, "p-studio": 35000 }, day: 20, variance: 0.3 },
  ];
  for (let m = -12; m <= 1; m++) {
    const ms = addMonths(startOfMonth(t), m);
    for (const p of properties) {
      for (const item of monthly) {
        const base = item.base[p.id];
        if (!base) continue;
        const amount = Math.round((base * (1 + (r() - 0.5) * 2 * item.variance)) / 500) * 500;
        const dueDate = addDays(ms, item.day - 1);
        const past = diffDays(dueDate, t) > 3;
        // leave one bill overdue for the demo
        const forceOverdue = m === -1 && item.category === "Water" && p.id === "p-garden";
        expenses.push({
          id: `e-${e++}`,
          propertyId: p.id,
          kind: item.kind,
          category: item.category,
          provider: item.provider,
          amount,
          dueDate,
          paidDate: past && !forceOverdue ? addDays(dueDate, -Math.floor(r() * 3)) : undefined,
          recurrence: "monthly",
        });
      }
    }
  }
  // A few one-off maintenance jobs
  const oneOffs: [string, ExpenseCategory, string, string, number, number][] = [
    ["p-ocean", "Maintenance & Repairs", "CoolAir Services", "AC servicing – both bedrooms", 140000, -95],
    ["p-garden", "Maintenance & Repairs", "Mussa Plumbing", "Fix leaking shower valve", 85000, -40],
    ["p-studio", "Supplies", "City Supermarket", "Welcome pack restock", 45000, -12],
    ["p-garden", "Insurance", "Jubilee Insurance", "Annual property cover", 950000, 9],
    ["p-ocean", "Property Tax", "Municipal Council", "Annual property rate", 320000, 21],
  ];
  for (const [pid, cat, provider, desc, amount, offset] of oneOffs) {
    const dueDate = addDays(t, offset);
    expenses.push({
      id: `e-${e++}`,
      propertyId: pid,
      kind: cat === "Maintenance & Repairs" || cat === "Supplies" ? "service" : "bill",
      category: cat,
      provider,
      description: desc,
      amount,
      dueDate,
      paidDate: offset < 0 ? dueDate : undefined,
      recurrence: cat === "Insurance" || cat === "Property Tax" ? "yearly" : "none",
    });
  }

  // ---- Inventory ---------------------------------------------------------
  const template: [string, InventoryItem["category"], number, string, number][] = [
    ["Bed sheet sets", "Linen & Towels", 3, "sets", 45000],
    ["Bath towels", "Linen & Towels", 4, "pcs", 18000],
    ["Pillows", "Linen & Towels", 2, "pcs", 25000],
    ["Toilet paper", "Toiletries", 12, "rolls", 1200],
    ["Shower gel", "Toiletries", 4, "bottles", 8000],
    ["Dish soap", "Cleaning Supplies", 2, "bottles", 4500],
    ["Coffee & tea pack", "Kitchen", 3, "packs", 12000],
    ["Plates", "Kitchen", 2, "pcs", 6000],
    ["Smart TV", "Electronics", 1, "unit", 950000],
    ["Wi-Fi router", "Electronics", 1, "unit", 180000],
    ["Refrigerator", "Appliances", 1, "unit", 1400000],
    ["Sofa", "Furniture", 1, "unit", 1800000],
  ];
  const inventory: InventoryItem[] = [];
  let iId = 1;
  for (const p of properties) {
    const mult = p.bedrooms;
    for (const [name, category, perBed, unit, cost] of template) {
      const single = unit === "unit";
      const target = single ? 1 : perBed * mult;
      const min = single ? 1 : Math.max(1, Math.round(target * 0.5));
      const qty = single ? 1 : Math.max(0, Math.round(target * (0.3 + r() * 0.9)));
      inventory.push({
        id: `i-${iId++}`,
        propertyId: p.id,
        name,
        category,
        quantity: qty,
        minQuantity: min,
        unit,
        unitCost: cost,
        condition: single ? (r() < 0.15 ? "fair" : "good") : category === "Linen & Towels" && r() < 0.15 ? "replace" : "good",
        lastChecked: addDays(t, -Math.floor(r() * 30)),
      });
    }
  }

  return {
    version: DATA_VERSION,
    settings: { ...DEFAULT_SETTINGS, website: { ...DEFAULT_WEBSITE } },
    properties,
    bookings,
    inventory,
    expenses,
    events: [],
    feedback: [],
  };
}

export const DEFAULT_WEBSITE: WebsiteSettings = {
  enabled: true,
  tagline: "Stay in a home, not a hotel.",
  intro: "Short stays in Dodoma. Book directly with us and pay securely by card.",
  contactEmail: "",
  contactPhone: "",
  whatsapp: "",
  cancellationPolicy:
    "Free cancellation up to 7 days before check-in for a full refund. Cancellations within 7 days of check-in are refunded 50%. No-shows are not refunded.",
  holdMinutes: 30,
  paymentFeePercent: 3.5,
  notifyEmail: "",
  manualPayments: { enabled: false, holdHours: 24, accounts: [], note: "" },
};

export const DEFAULT_SETTINGS: AppData["settings"] = {
  businessName: "Cozy Homes",
  currency: "TZS",
  locale: "en-TZ",
  defaultCheckInTime: "14:00",
  defaultCheckOutTime: "10:00",
  website: DEFAULT_WEBSITE,
};

/** Your real homes with no bookings yet: what a new install starts with. */
export function createStarterData(): AppData {
  return { ...emptyData(), properties: structuredClone(MY_HOMES) };
}

/** Pure (no clock access) so it is safe to call while prerendering. */
export function emptyData(): AppData {
  return {
    version: DATA_VERSION,
    settings: { ...DEFAULT_SETTINGS, website: { ...DEFAULT_WEBSITE } },
    properties: [],
    bookings: [],
    inventory: [],
    expenses: [],
    events: [],
    feedback: [],
  };
}

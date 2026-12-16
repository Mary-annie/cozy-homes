export type ID = string;

/** ISO date string, YYYY-MM-DD */
export type DateStr = string;

export type PropertyStatus = "active" | "inactive";

export interface Property {
  id: ID;
  name: string;
  address: string;
  city: string;
  type: "Apartment" | "House" | "Villa" | "Studio" | "Cottage" | "Room";
  bedrooms: number;
  bathrooms: number;
  maxGuests: number;
  nightlyRate: number;
  cleaningFee: number;
  color: string;
  status: PropertyStatus;
  notes?: string;
  /* ---- public website ---- */
  /** show this home on the booking website */
  listed: boolean;
  /** URL part, e.g. "ocean-view-apartment" → /stays/ocean-view-apartment */
  slug: string;
  headline?: string;
  description?: string;
  amenities: string[];
  /** image URLs (uploaded photos are served from /api/media/…) */
  photos: string[];
  minNights: number;
  houseRules?: string;
  /** shown to the guest only after payment (directions, key box, wifi…) */
  arrivalInfo?: string;
}

export const BOOKING_CHANNELS = [
  "Airbnb",
  "Booking.com",
  "VRBO",
  "Direct",
  "Website",
  "Other",
] as const;
export type BookingChannel = (typeof BOOKING_CHANNELS)[number];

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "checked-in",
  "checked-out",
  "cancelled",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface Booking {
  id: ID;
  propertyId: ID;
  guestName: string;
  guestPhone?: string;
  guestEmail?: string;
  guests: number;
  channel: BookingChannel;
  checkIn: DateStr;
  checkOut: DateStr;
  checkInTime: string; // HH:mm
  checkOutTime: string; // HH:mm
  nightlyRate: number;
  cleaningFee: number;
  platformFee: number; // commission deducted by channel
  amountPaid: number;
  status: BookingStatus;
  notes?: string;
  /* ---- set for bookings made on the website ---- */
  source?: "portal" | "website";
  /** short code the guest sees, e.g. CH-7K3F9Q */
  reference?: string;
  /** secret that lets the guest open their confirmation page */
  guestToken?: string;
  guestCountry?: string;
  createdAt?: string; // ISO timestamp
  /** unpaid website bookings stop blocking the calendar after this time */
  holdExpiresAt?: string;
  payment?: BookingPayment;
}

export type PaymentStatus = "pending" | "paid" | "failed" | "expired" | "refunded";

export interface BookingPayment {
  /** "manual": the guest pays by Lipa Namba or bank transfer and the owner confirms it */
  provider: "pesapal" | "test" | "manual";
  status: PaymentStatus;
  amount: number;
  currency: string;
  trackingId?: string;
  method?: string; // e.g. "Visa", "MasterCard"
  confirmationCode?: string;
  paidAt?: string;
  lastChecked?: string;
  message?: string;
  /** set when a payment landed but the booking needs the owner: dates taken meanwhile, or the amount doesn't match */
  issue?: "clash" | "amount";
  /* ---- manual payments: what the guest told us after paying ---- */
  /** transaction code from the guest's M-Pesa / Mixx / Airtel SMS or bank receipt */
  guestCode?: string;
  /** number or account the guest paid from */
  guestPaidFrom?: string;
  reportedAt?: string;
}

export const INVENTORY_CATEGORIES = [
  "Linen & Towels",
  "Kitchen",
  "Toiletries",
  "Cleaning Supplies",
  "Electronics",
  "Furniture",
  "Appliances",
  "Other",
] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export type ItemCondition = "good" | "fair" | "replace";

export interface InventoryItem {
  id: ID;
  propertyId: ID;
  name: string;
  category: InventoryCategory;
  quantity: number;
  minQuantity: number;
  unit: string;
  unitCost: number;
  condition: ItemCondition;
  lastChecked: DateStr;
  notes?: string;
}

export const EXPENSE_CATEGORIES = [
  "Electricity",
  "Water",
  "Internet",
  "Gas",
  "Cleaning",
  "Laundry",
  "Maintenance & Repairs",
  "Security",
  "Gardening",
  "Supplies",
  "Property Tax",
  "Insurance",
  "Rent / Mortgage",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type ExpenseKind = "bill" | "service";
export type Recurrence = "none" | "monthly" | "quarterly" | "yearly";

export interface Expense {
  id: ID;
  propertyId: ID;
  kind: ExpenseKind;
  category: ExpenseCategory;
  provider: string;
  description?: string;
  amount: number;
  dueDate: DateStr;
  paidDate?: DateStr;
  recurrence: Recurrence;
  reference?: string; // meter no., account no., invoice no.
}

export interface Settings {
  businessName: string;
  currency: string; // ISO 4217
  locale: string;
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
  website: WebsiteSettings;
}

export interface WebsiteSettings {
  enabled: boolean;
  tagline: string;
  intro: string;
  contactEmail: string;
  contactPhone: string;
  whatsapp: string;
  cancellationPolicy: string;
  /** minutes an unpaid booking holds the dates */
  holdMinutes: number;
  /** card processing fee %, recorded as the booking's platform fee */
  paymentFeePercent: number;
  /** email address that receives "new website booking" alerts */
  notifyEmail: string;
  /** Lipa Namba / bank transfer, confirmed by hand */
  manualPayments: ManualPaymentSettings;
}

export interface PaymentAccount {
  id: ID;
  kind: "mobile" | "bank";
  /** e.g. "M-Pesa Lipa Namba", "Mixx by Yas Lipa Namba", "CRDB Bank" */
  label: string;
  /** the Lipa Namba or bank account number */
  number: string;
  /** the registered name guests see when they pay */
  name: string;
  /** branch, SWIFT code, anything else a guest needs */
  details: string;
}

export interface ManualPaymentSettings {
  enabled: boolean;
  /** hours the dates stay held while the guest pays */
  holdHours: number;
  accounts: PaymentAccount[];
  /** extra instructions shown to guests with the payment details */
  note: string;
}

export type SiteEventType =
  | "website-booking-paid"
  | "website-booking-started"
  | "website-booking-requested"
  | "website-payment-reported"
  | "website-payment-failed"
  | "website-hold-expired"
  | "website-feedback";

/** Things that happened on the public website, shown in the portal's notifications. */
export interface SiteEvent {
  id: ID;
  type: SiteEventType;
  createdAt: string; // ISO timestamp
  title: string;
  body: string;
  bookingId?: ID;
  propertyId?: ID;
}

/** A guest's rating and comment, sent from the feedback page the welcome-card QR code opens. */
export interface Feedback {
  id: ID;
  propertyId: ID;
  /** 1 to 5 */
  rating: number;
  comment: string;
  guestName: string;
  /** booking reference the guest typed, if they had one (e.g. CH-7K3F9Q) */
  stayRef?: string;
  createdAt: string; // ISO timestamp
}

export interface AppData {
  version: number;
  settings: Settings;
  properties: Property[];
  bookings: Booking[];
  inventory: InventoryItem[];
  expenses: Expense[];
  events: SiteEvent[];
  feedback: Feedback[];
}

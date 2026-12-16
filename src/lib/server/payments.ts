import "server-only";
import type { Booking, BookingPayment, Property, WebsiteSettings } from "../types";
import { getMeta, setMeta } from "./store";

/**
 * Payment providers. Pesapal handles real card payments (and can enable
 * M-Pesa, Airtel Money, Mixx by Yas later from the Pesapal dashboard, with no code change).
 * "test" is a built-in simulator so the whole flow can be tried before
 * a Pesapal merchant account is ready. It never takes real money.
 */

export type ProviderName = "pesapal" | "test";

export interface CheckoutResult {
  redirectUrl: string;
  trackingId: string;
}

export interface StatusResult {
  status: "paid" | "failed" | "pending" | "refunded";
  method?: string;
  confirmationCode?: string;
  message?: string;
  amount?: number;
  currency?: string;
}

export interface PaymentConfig {
  provider: ProviderName | null;
  live: boolean;
  /** why online payment is unavailable, if it is */
  reason?: string;
}

export function paymentConfig(): PaymentConfig {
  const prod = process.env.NODE_ENV === "production";
  const forced = process.env.PAYMENT_PROVIDER;
  const hasPesapal = Boolean(process.env.PESAPAL_CONSUMER_KEY && process.env.PESAPAL_CONSUMER_SECRET);
  // The simulator lets anyone mark their own booking paid, so it never runs in production.
  if (forced === "test" && !prod) return { provider: "test", live: false };
  if (hasPesapal) return { provider: "pesapal", live: (process.env.PESAPAL_ENV || "sandbox") === "live" };
  if (!prod) return { provider: "test", live: false };
  return {
    provider: null,
    live: false,
    reason: "Online payment isn't set up yet. Add your Pesapal keys (see README) to start taking bookings.",
  };
}

/** Lipa Namba / bank transfer is offered once it's switched on and has at least one account. */
export function manualPaymentsReady(w: WebsiteSettings) {
  return w.manualPayments.enabled && w.manualPayments.accounts.some((a) => a.number.trim());
}

export type PaymentMethod = "card" | "manual";

/** The ways a guest can pay right now: card (Pesapal, or the simulator locally) and/or Lipa Namba / bank. */
export function bookingPayments(w: WebsiteSettings) {
  const card = paymentConfig();
  const manual = manualPaymentsReady(w);
  return {
    card: card.provider,
    manual,
    open: Boolean(card.provider) || manual,
    /** shown to guests when there's no way to pay online */
    reason: card.provider || manual ? undefined : "Online booking isn't open yet. Please contact us to book these dates.",
  };
}

export function publicBaseUrl(fallbackOrigin: string) {
  return (process.env.PUBLIC_BASE_URL || fallbackOrigin).replace(/\/+$/, "");
}

/**
 * The address put into payment links and guest emails. In production it must come
 * from PUBLIC_BASE_URL: the request's own address is built from the Host header,
 * which anyone can fake to make our emails link to their site. Null = not set up.
 */
export function siteBaseUrl(fallbackOrigin: string): string | null {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") {
    console.error("[config] PUBLIC_BASE_URL is not set: online booking is switched off until it is.");
    return null;
  }
  return fallbackOrigin.replace(/\/+$/, "");
}

/* ------------------------------------------------------------------ */
/* Pesapal API 3.0                                                      */
/* ------------------------------------------------------------------ */
function pesapalBase() {
  if (process.env.PESAPAL_API_URL) return process.env.PESAPAL_API_URL.replace(/\/+$/, "");
  return (process.env.PESAPAL_ENV || "sandbox") === "live"
    ? "https://pay.pesapal.com/v3"
    : "https://cybqa.pesapal.com/pesapalv3";
}

let tokenCache: { token: string; exp: number } | null = null;

async function pesapalToken(): Promise<string> {
  if (tokenCache && tokenCache.exp > Date.now() + 30_000) return tokenCache.token;
  const res = await fetch(`${pesapalBase()}/api/Auth/RequestToken`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      consumer_key: process.env.PESAPAL_CONSUMER_KEY,
      consumer_secret: process.env.PESAPAL_CONSUMER_SECRET,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { token?: string; expiryDate?: string; error?: { message?: string } };
  if (!res.ok || !body.token) throw new Error(`Pesapal sign-in failed: ${body.error?.message ?? res.status}`);
  const exp = body.expiryDate ? Date.parse(body.expiryDate) : NaN;
  tokenCache = { token: body.token, exp: Number.isFinite(exp) ? exp : Date.now() + 4 * 60_000 };
  return body.token;
}

type PesapalError = { error?: { code?: string; message?: string } | null };

/** Calls Pesapal and returns the body as-is. Pesapal reports most errors with HTTP 200 and an `error` object. */
async function pesapalRaw<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<{ ok: boolean; json: T & PesapalError }> {
  const token = await pesapalToken();
  const res = await fetch(`${pesapalBase()}${path}`, {
    method,
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as T & PesapalError;
  return { ok: res.ok, json };
}

async function pesapal<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const { ok, json } = await pesapalRaw<T>(method, path, body);
  if (!ok || (json.error && json.error.message)) {
    throw new Error(`Pesapal ${path.split("?")[0]} failed: ${json.error?.message ?? "HTTP error"}`);
  }
  return json;
}

/** True for addresses Pesapal can't reach (it refuses to register them for payment notifications). */
export function isLocalUrl(url: string) {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, "");
  } catch {
    return true;
  }
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    !host.includes(".")
  );
}

/** Registers (once) the URL Pesapal calls when a payment changes, and remembers its id. */
async function pesapalIpnId(baseUrl: string): Promise<string> {
  if (process.env.PESAPAL_IPN_ID) return process.env.PESAPAL_IPN_ID;
  if (isLocalUrl(baseUrl)) {
    throw new Error(
      `Pesapal can't send payment notifications to a local address (${baseUrl}). Set PUBLIC_BASE_URL to your public https address, or PESAPAL_IPN_ID to test on your own computer (see README).`,
    );
  }
  const url = `${baseUrl}/api/payments/pesapal/ipn`;
  const key = `pesapal_ipn:${pesapalBase()}:${url}`;
  const known = await getMeta(key);
  if (known) return known;
  const r = await pesapal<{ ipn_id: string }>("POST", "/api/URLSetup/RegisterIPN", {
    url,
    ipn_notification_type: "GET",
  });
  await setMeta(key, r.ipn_id);
  return r.ipn_id;
}

/** Back to checkout with the same dates: where "Cancel" on the card page takes the guest. */
export function checkoutUrl(baseUrl: string, b: Pick<Booking, "checkIn" | "checkOut" | "guests">, p: Pick<Property, "slug">) {
  return `${baseUrl}/book/${p.slug}?checkIn=${b.checkIn}&checkOut=${b.checkOut}&guests=${b.guests}`;
}

function splitName(full: string) {
  const parts = full.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") || parts[0] || "" };
}

/* ------------------------------------------------------------------ */
/* Public API used by the booking engine                               */
/* ------------------------------------------------------------------ */
export async function createCheckout(
  provider: ProviderName,
  b: Booking,
  p: Property,
  amount: number,
  currency: string,
  baseUrl: string,
): Promise<CheckoutResult> {
  const returnUrl = `${baseUrl}/book/confirmation?ref=${encodeURIComponent(b.reference!)}&t=${encodeURIComponent(b.guestToken!)}`;

  if (provider === "test") {
    return {
      redirectUrl: `${baseUrl}/pay/test?ref=${encodeURIComponent(b.reference!)}&t=${encodeURIComponent(b.guestToken!)}`,
      trackingId: `test-${b.reference}`,
    };
  }

  const ipnId = await pesapalIpnId(baseUrl);
  const name = splitName(b.guestName);
  const order = await pesapal<{ order_tracking_id: string; redirect_url: string }>(
    "POST",
    "/api/Transactions/SubmitOrderRequest",
    {
      // unique per attempt, so a guest can retry a failed payment
      id: `${b.reference}-${Date.now().toString(36)}`.slice(0, 50),
      currency,
      amount: Math.round(amount * 100) / 100,
      description: `${p.name}: ${b.checkIn} to ${b.checkOut} (${b.reference})`.slice(0, 100),
      callback_url: returnUrl,
      cancellation_url: checkoutUrl(baseUrl, b, p),
      notification_id: ipnId,
      redirect_mode: "TOP_WINDOW",
      billing_address: {
        email_address: b.guestEmail || undefined,
        phone_number: b.guestPhone || undefined,
        country_code: (b.guestCountry || "").length === 2 ? b.guestCountry : undefined,
        first_name: name.first,
        last_name: name.last,
      },
    },
  );
  return { redirectUrl: order.redirect_url, trackingId: order.order_tracking_id };
}

export async function checkPayment(provider: BookingPayment["provider"], b: Booking): Promise<StatusResult> {
  // test and manual payments have nobody to ask: the stored status is the truth
  if (provider !== "pesapal" || !b.payment?.trackingId) {
    const s = b.payment?.status;
    return { status: s === "paid" ? "paid" : s === "failed" ? "failed" : s === "refunded" ? "refunded" : "pending" };
  }
  const { ok, json: r } = await pesapalRaw<{
    status_code?: number;
    payment_status_description?: string;
    payment_method?: string;
    confirmation_code?: string;
    description?: string;
    amount?: number;
    currency?: string;
  }>("GET", `/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(b.payment.trackingId)}`);
  // An order the guest hasn't paid yet comes back as status_code 0 with the error
  // "payment_details_not_found" ("Pending Payment"). That's normal, not a failure.
  if (r.error?.code === "payment_details_not_found") return { status: "pending" };
  if (!ok || r.error?.message) throw new Error(`Pesapal status check failed: ${r.error?.message ?? "HTTP error"}`);
  const code = Number(r.status_code);
  const desc = (r.payment_status_description ?? "").toLowerCase();
  const status: StatusResult["status"] =
    code === 1 || desc === "completed"
      ? "paid"
      : code === 2 || desc === "failed"
        ? "failed"
        : code === 3 || desc === "reversed"
          ? "refunded"
          : "pending";
  return {
    status,
    method: r.payment_method || undefined,
    confirmationCode: r.confirmation_code || undefined,
    message: r.description || undefined,
    amount: typeof r.amount === "number" ? r.amount : undefined,
    currency: r.currency || undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Health check shown in Portal → Settings                             */
/* ------------------------------------------------------------------ */
export interface PesapalHealth {
  keysOk: boolean;
  keysError?: string;
  notifyUrl: string;
  notifyOk: boolean;
  notifyIssue?: string;
}

export async function pesapalHealth(baseUrl: string): Promise<PesapalHealth> {
  const notifyUrl = `${baseUrl}/api/payments/pesapal/ipn`;
  let keysOk = false;
  let keysError: string | undefined;
  try {
    await pesapalToken();
    keysOk = true;
  } catch (e) {
    keysError = (e as Error).message;
  }
  let notifyOk = true;
  let notifyIssue: string | undefined;
  if (process.env.PESAPAL_IPN_ID) {
    notifyIssue = "Using the notification id in PESAPAL_IPN_ID.";
  } else if (isLocalUrl(baseUrl)) {
    notifyOk = false;
    notifyIssue =
      "This is a local address, which Pesapal won't accept, so card payments can't start. Online, set PUBLIC_BASE_URL. To try Pesapal on your own computer, set PESAPAL_IPN_ID (see README).";
  } else if (!baseUrl.startsWith("https://")) {
    notifyOk = false;
    notifyIssue = "Use an https address in PUBLIC_BASE_URL. Guests are sent back here after paying.";
  } else if (!process.env.PUBLIC_BASE_URL) {
    notifyIssue = "PUBLIC_BASE_URL isn't set, so this address was guessed from your browser. Set it to your real address.";
  }
  return { keysOk, keysError, notifyUrl, notifyOk, notifyIssue };
}

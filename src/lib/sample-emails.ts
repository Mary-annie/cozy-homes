import type { RawEmail } from "./email-parser";

/**
 * Realistic sample emails, used for the "Try with sample emails" preview
 * (before Gmail is connected) and for testing the parser.
 * Dates are relative to `now` so the preview always looks current.
 */
export function sampleEmails(now = new Date()): RawEmail[] {
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
  const d = (days: number) => new Date(now.getTime() + days * 86_400_000);
  const md = (x: Date) => x.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const full = (x: Date) =>
    x.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const dmy = (x: Date) => x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return [
    {
      id: "s1",
      threadId: "s1",
      from: "Airbnb <automated@airbnb.com>",
      subject: `Reservation confirmed - Grace Kimaro arrives ${md(d(6))}`,
      date: ago(2).toISOString(),
      snippet: `New booking confirmed! Grace arrives ${md(d(6))}.`,
      text: `New booking confirmed! Grace arrives ${md(d(6))}.\nOcean View Apartment\nCheck-in\n${full(d(6))}\n3:00 PM\nCheckout\n${full(d(9))}\n11:00 AM\nGuests\n2 adults\nConfirmation code\nHMQ8X2KD4P\nYou earn\nTZS 465,000`,
    },
    {
      id: "s2",
      threadId: "s2",
      from: "Booking.com <noreply@booking.com>",
      subject: "Booking.com – New booking! (5129384761, " + full(d(12)) + ")",
      date: ago(5).toISOString(),
      snippet: "You have a new booking for Garden Villa.",
      text: `You have a new booking!\nProperty: Garden Villa\nGuest name: Michael Brown\nCheck-in: ${full(d(12))}\nCheck-out: ${full(d(16))}\nNumber of guests: 4 adults\nBooking number: 5129384761\nTotal price: US$ 420.00`,
    },
    {
      id: "s3",
      threadId: "s3",
      from: "Airbnb <express@airbnb.com>",
      subject: `RE: Reservation at City Studio for ${md(d(3))} - ${md(d(5))}`,
      date: ago(9).toISOString(),
      snippet: "Salma Omari: Hi! Is early check-in possible? We land at 9am.",
      text: "Salma Omari sent you a message\nHi! Is early check-in possible? We land at 9am.\nReply",
    },
    {
      id: "s4",
      threadId: "s4",
      from: "Booking.com <noreply@booking.com>",
      subject: "Cancellation: booking 5108872233",
      date: ago(26).toISOString(),
      snippet: "The guest has cancelled their booking.",
      text: `Booking cancelled\nGuest name: Lukas Weber\nCheck-in: ${dmy(d(20))}\nCheck-out: ${dmy(d(23))}\nBooking number: 5108872233`,
    },
    {
      id: "s5",
      threadId: "s5",
      from: "TANESCO <billing@tanesco.co.tz>",
      subject: "Your electricity bill is ready",
      date: ago(30).toISOString(),
      snippet: "Account 0457712: amount due TZS 186,400",
      text: `Dear customer,\nAccount number: 0457712\nAmount due: TZS 186,400\nDue date: ${dmy(d(10))}\nThank you.`,
    },
    {
      id: "s6",
      threadId: "s6",
      from: "Airbnb <automated@airbnb.com>",
      subject: "We sent a payout of TZS 1,240,500",
      date: ago(50).toISOString(),
      snippet: "Your payout of TZS 1,240,500 was sent.",
      text: "Payout sent\nAmount: TZS 1,240,500\nIt should arrive in 3-5 business days.",
    },
    {
      id: "s7",
      threadId: "s7",
      from: "Vrbo <reservations@vrbo.com>",
      subject: `Reservation altered: Daniel Okafor, ${md(d(14))} – ${md(d(18))}`,
      date: ago(70).toISOString(),
      snippet: "The traveler changed their dates.",
      text: `The reservation was changed.\nTraveler: Daniel Okafor\nNew dates: ${md(d(14))} – ${md(d(18))}\n3 guests`,
    },
    {
      id: "s8",
      threadId: "s8",
      from: "Fibre ISP <accounts@fibreisp.co.tz>",
      subject: "Invoice INV-20931 for internet service",
      date: ago(96).toISOString(),
      snippet: "Total: TSh 95,000",
      text: `Invoice INV-20931\nService: Home Fibre 50Mbps\nTotal: TSh 95,000\nPay by ${dmy(d(5))}`,
    },
    {
      id: "s9",
      threadId: "s9",
      from: "Airbnb <automated@airbnb.com>",
      subject: "Airbnb: discover new hosting tools",
      date: ago(120).toISOString(),
      snippet: "Marketing email",
      text: "Check out our latest features.",
    },
  ];
}

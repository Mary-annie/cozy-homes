import type { Property } from "./types";

/**
 * Your real homes. New installs start with these, and so does
 * Settings → "Clear demo data & start fresh".
 *
 * Details come from the Airbnb listing "The Cozy Haven" and the photo shoot.
 * A nightly rate of 0 shows "price on request" on the website and blocks
 * card bookings. Prices can be changed any time in Portal → Properties → Edit.
 */
const photos = (slug: string, n: number) =>
  Array.from({ length: n }, (_, i) => `/homes/${slug}/${String(i + 1).padStart(2, "0")}.jpg`);

export const MY_HOMES: Property[] = [
  {
    id: "p-cozy-haven-01",
    name: "Cozy Haven 01",
    address: "",
    city: "Dodoma",
    type: "Apartment",
    bedrooms: 1,
    bathrooms: 1,
    maxGuests: 2,
    nightlyRate: 60000,
    cleaningFee: 0,
    color: "#0d9488",
    status: "active",
    notes:
      "Airbnb listing: https://www.airbnb.com/rooms/1529818130860899129 (The Cozy Haven, rated 4.93 from 14 reviews in Nov 2026). Shared parking space.",
    listed: true,
    slug: "cozy-haven-01",
    headline: "A calm one-bedroom in a quiet part of Dodoma",
    description:
      "A comfortable, thoughtfully put-together one-bedroom apartment in a quiet residential area of Dodoma, close to restaurants, shops, transport routes and the city's business areas.\n\nThe bedroom has a queen bed and an open wardrobe with fresh towels and slippers. A desk and chair make a proper workspace, with a smart TV, full-length mirror and an iron and ironing board. The kitchenette has a gas stove, microwave, mini fridge, kettle and the basics for simple meals. The bathroom has a shower, toilet and basin.\n\nCheck-in is self-service with a lockbox, so there's no waiting for keys. Parking is on the premises.",
    amenities: [
      "Queen bed",
      "Wi-Fi",
      "Dedicated workspace",
      "Smart TV",
      "Kitchenette",
      "Gas stove",
      "Microwave",
      "Mini fridge",
      "Kettle",
      "Iron and ironing board",
      "Towels and toiletries",
      "Free parking on premises",
      "Self check-in with lockbox",
    ],
    photos: photos("cozy-haven-01", 13),
    minNights: 2,
    houseRules: "",
    arrivalInfo:
      "Self check-in: your lockbox code and directions are sent to you by WhatsApp or email before you arrive. Parking is on the premises in the shared space.",
  },
];

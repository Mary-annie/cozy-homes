import "server-only";
import { randomBytes } from "node:crypto";
import type { Feedback } from "../types";
import { mutate, readStore } from "./store";

/* Keep one visitor from flooding the portal: 5 submissions per 30 minutes. */
const byIp = new Map<string, number[]>();
export function allowFeedbackAttempt(ip: string): boolean {
  const now = Date.now();
  if (byIp.size > 5_000) byIp.clear(); // keep memory bounded under a flood
  const recent = (byIp.get(ip) ?? []).filter((t) => now - t < 30 * 60_000);
  if (recent.length >= 5) return false;
  recent.push(now);
  byIp.set(ip, recent);
  return true;
}

/** The home a feedback link (/feedback/<slug>) belongs to, or null. */
export async function feedbackProperty(slug: string) {
  const { data } = await readStore();
  const p = data.properties.find((x) => x.slug === slug);
  return p ? { id: p.id, name: p.name, slug: p.slug } : null;
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function submitFeedback(input: {
  slug?: unknown;
  rating?: unknown;
  comment?: unknown;
  guestName?: unknown;
  stayRef?: unknown;
}): Promise<{ ok: true } | { error: string }> {
  const rating = Math.round(Number(input.rating));
  if (!(rating >= 1 && rating <= 5)) return { error: "Please choose a star rating." };
  const home = await feedbackProperty(clean(input.slug, 80));
  if (!home) return { error: "We couldn't find that home." };

  const comment = String(input.comment ?? "").trim().slice(0, 2000);
  const guestName = clean(input.guestName, 60);
  const stayRef = clean(input.stayRef, 20).toUpperCase();
  const createdAt = new Date().toISOString();

  await mutate((d) => {
    const fb: Feedback = {
      id: `fb-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`,
      propertyId: home.id,
      rating,
      comment,
      guestName,
      stayRef: stayRef || undefined,
      createdAt,
    };
    d.feedback.push(fb);
    if (d.feedback.length > 5000) d.feedback = d.feedback.slice(-5000);
    d.events.push({
      id: `ev-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`,
      type: "website-feedback",
      createdAt,
      title: `${rating} of 5 stars from ${guestName || "a guest"}`,
      body: `${home.name}${comment ? `: ${comment.slice(0, 140)}` : ""}`,
      propertyId: home.id,
    });
    if (d.events.length > 500) d.events = d.events.slice(-500);
  });
  return { ok: true };
}

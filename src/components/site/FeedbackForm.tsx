"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const field =
  "w-full rounded-xl border border-site-line bg-site-card px-4 py-3 text-base text-site-ink placeholder:text-site-muted/60 focus:border-site-pine focus:ring-2 focus:ring-site-pine/20 focus:outline-none";

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function FeedbackForm({ slug, home }: { slug: string; home: string }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [guestName, setGuestName] = useState("");
  const [stayRef, setStayRef] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="rounded-[24px] border border-site-line bg-site-card p-8 text-center">
        <h1 className="site-display text-4xl font-semibold">Asante sana!</h1>
        <p className="mt-3 text-site-muted">Thank you for staying at {home}. Your feedback helps us look after our next guests.</p>
        <Link href="/" className="mt-6 inline-block text-sm underline underline-offset-4">
          Back to the website
        </Link>
      </div>
    );
  }

  const shown = hover || rating;
  return (
    <form
      className="rounded-[24px] border border-site-line bg-site-card p-6 sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!rating) return setError("Please choose a star rating.");
        setBusy(true);
        setError(null);
        const r = await fetch("/api/public/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, rating, guestName, stayRef, comment }),
        }).catch(() => null);
        const body = r ? await r.json().catch(() => ({})) : {};
        setBusy(false);
        if (r?.ok) return setDone(true);
        setError(body.error ?? "We couldn't reach the server. Check your connection and try again.");
      }}
    >
      <h1 className="site-display text-4xl font-semibold">How was your stay?</h1>
      <p className="mt-2 text-site-muted">{home}</p>

      <div className="mt-6" role="radiogroup" aria-label="Rating out of 5">
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} of 5 stars`}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              className="rounded-md p-1 focus-visible:outline-2 focus-visible:outline-site-pine"
            >
              <Star className={`size-10 ${n <= shown ? "fill-site-sun text-site-sun" : "text-site-line"}`} />
            </button>
          ))}
        </div>
        <p className="mt-1 h-5 text-sm text-site-muted">{WORDS[shown]}</p>
      </div>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm text-site-muted">Anything you&apos;d like to tell us?</span>
        <textarea className={field} rows={4} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm text-site-muted">Your name (optional)</span>
          <input className={field} maxLength={60} autoComplete="name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-site-muted">Booking reference (optional)</span>
          <input className={`${field} tnum uppercase`} maxLength={20} placeholder="CH-XXXXXX" value={stayRef} onChange={(e) => setStayRef(e.target.value)} />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="mt-6 w-full rounded-xl bg-site-pine px-5 py-3 font-semibold text-white hover:bg-site-deep disabled:opacity-60"
      >
        {busy ? "Sending" : "Send feedback"}
      </button>
    </form>
  );
}

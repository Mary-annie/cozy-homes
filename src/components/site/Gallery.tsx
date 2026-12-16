"use client";

import { ChevronLeft, ChevronRight, Grid2x2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Photo grid for a home: one large photo, two beside it, and a button that
 * opens every photo full screen (arrow keys / swipe-friendly buttons, Esc to close).
 */
export function Gallery({ photos, name }: { photos: string[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = photos.length;
  const alt = (i: number) => `${name}, photo ${i + 1} of ${n}`;

  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, go]);

  const tile = (i: number, cls: string) => (
    <button
      key={i}
      type="button"
      onClick={() => setOpen(i)}
      className={`group relative overflow-hidden bg-site-sea focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-pine ${cls}`}
      aria-label={`Open ${alt(i)}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photos[i]}
        alt={alt(i)}
        loading={i === 0 ? "eager" : "lazy"}
        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
      />
    </button>
  );

  return (
    <>
      <div className="relative mt-8">
        {n >= 3 ? (
          <div className="grid gap-3 md:h-[520px] md:grid-cols-[2fr_1fr] md:grid-rows-2">
            {tile(0, "aspect-[3/2] rounded-[28px] md:row-span-2 md:aspect-auto")}
            {tile(1, "hidden rounded-[22px] md:block")}
            {tile(2, "hidden rounded-[22px] md:block")}
          </div>
        ) : (
          tile(0, "block aspect-[3/2] w-full rounded-[28px] md:aspect-[12/5]")
        )}
        {n > 1 && (
          <button
            type="button"
            onClick={() => setOpen(0)}
            className="absolute right-4 bottom-4 inline-flex items-center gap-2 rounded-full bg-site-card/95 px-4 py-2 text-sm font-medium text-site-ink shadow-lg hover:bg-white"
          >
            <Grid2x2 className="size-4" /> See all {n} photos
          </button>
        )}
      </div>

      {open !== null &&
        createPortal(
          <div className="fixed inset-0 z-50 flex flex-col bg-site-deep/95 text-white" role="dialog" aria-modal="true" aria-label={`${name} photos`}>
            <div className="flex items-center justify-between px-4 py-3 sm:px-6">
              <p className="tnum text-sm text-white/80">
                {open + 1} / {n}
              </p>
              <button
                type="button"
                onClick={() => setOpen(null)}
                aria-label="Close photos"
                className="flex size-10 items-center justify-center rounded-full hover:bg-white/10"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photos[open]} alt={alt(open)} className="max-h-full max-w-full rounded-lg object-contain" />
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Previous photo"
                className="absolute left-2 flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:left-4"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="Next photo"
                className="absolute right-2 flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:right-4"
              >
                <ChevronRight className="size-6" />
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto px-4 pb-4 sm:justify-center sm:px-6">
              {photos.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={`Show photo ${i + 1}`}
                  className={`h-14 w-20 shrink-0 overflow-hidden rounded-md ring-2 ${i === open ? "ring-site-sun" : "ring-transparent opacity-60 hover:opacity-100"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

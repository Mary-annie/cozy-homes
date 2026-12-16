import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { FeedbackForm } from "@/components/site/FeedbackForm";
import { feedbackProperty } from "@/lib/server/feedback";

export const metadata: Metadata = { title: "Share your feedback", robots: { index: false } };

export default function FeedbackPage({ params }: PageProps<"/feedback/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[60vh] max-w-xl px-4" />}>
      <Feedback params={params} />
    </Suspense>
  );
}

async function Feedback({ params }: Pick<PageProps<"/feedback/[slug]">, "params">) {
  await connection();
  const { slug } = await params;
  const home = await feedbackProperty(slug);
  if (!home) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 sm:px-6">
        <h1 className="site-display text-4xl font-semibold">We couldn&apos;t find that home</h1>
        <p className="mt-4 text-site-muted">Try scanning the QR code on your welcome card again.</p>
        <Link href="/" className="mt-6 inline-block underline underline-offset-4">
          Go to the website
        </Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 sm:py-16">
      <FeedbackForm slug={home.slug} home={home.name} />
    </div>
  );
}

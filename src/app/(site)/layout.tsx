import { Mail, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { bookingPayments } from "@/lib/server/payments";
import { readStore } from "@/lib/server/store";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-site-paper text-site-ink">
      <Suspense fallback={<HeaderShell name="" />}>
        <Header />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
    </div>
  );
}

function HeaderShell({ name }: { name: string }) {
  return (
    <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
      <Link href="/" className="site-display text-2xl font-semibold tracking-tight text-site-ink">
        {name || " "}
      </Link>
      <nav className="flex items-center gap-6 text-sm text-site-muted">
        <Link href="/#homes" className="hover:text-site-ink">
          Our homes
        </Link>
        <a href="#contact" className="hover:text-site-ink">
          Contact
        </a>
      </nav>
    </header>
  );
}

async function Header() {
  await connection();
  const { data } = await readStore();
  return <HeaderShell name={data.settings.businessName} />;
}

async function Footer() {
  await connection();
  const { data } = await readStore();
  const s = data.settings;
  const w = s.website;
  const pay = bookingPayments(w);
  const wa = w.whatsapp.replace(/[^\d]/g, "");
  return (
    <footer id="contact" className="mt-24 bg-site-deep text-site-sea">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <p className="site-display text-3xl font-semibold text-white">{s.businessName}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-site-sea/80">{w.intro}</p>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-medium text-white">Talk to us</p>
          {w.contactPhone && (
            <a href={`tel:${w.contactPhone.replace(/\s/g, "")}`} className="flex items-center gap-2 hover:text-white">
              <Phone className="size-4" /> {w.contactPhone}
            </a>
          )}
          {wa && (
            <a href={`https://wa.me/${wa}`} className="flex items-center gap-2 hover:text-white" target="_blank" rel="noreferrer">
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          )}
          {w.contactEmail && (
            <a href={`mailto:${w.contactEmail}`} className="flex items-center gap-2 hover:text-white">
              <Mail className="size-4" /> {w.contactEmail}
            </a>
          )}
          {!w.contactPhone && !wa && !w.contactEmail && <p className="text-site-sea/70">Contact details coming soon.</p>}
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-medium text-white">Cancellations</p>
          <p className="leading-relaxed text-site-sea/80">{w.cancellationPolicy}</p>
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-5 text-xs text-site-sea/60 sm:px-6">
        <p>
          {pay.card
            ? "Card payments are processed securely by Pesapal. We never see or store your card number."
            : pay.manual
              ? "Pay by Lipa Namba or bank transfer. We confirm your booking as soon as your payment arrives."
              : ""}
        </p>
        <Link href="/admin" className="hover:text-white">
          Owner login
        </Link>
      </div>
    </footer>
  );
}

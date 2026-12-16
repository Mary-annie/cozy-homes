"use client";

import {
  Bell,
  Globe,
  Building2,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  Receipt,
  QrCode,
  Settings,
  Star,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useNotifications } from "@/lib/notifications";
import { useStore } from "@/lib/store";
import { NotificationBell } from "./notifications-ui";
import { prettyDate, today } from "@/lib/dates";
import { cn, PropertyDot } from "./ui";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/notifications", label: "Notifications", icon: Bell },
  { href: "/admin/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/admin/bookings", label: "Bookings", icon: ClipboardList },
  { href: "/admin/properties", label: "Properties", icon: Building2 },
  { href: "/admin/inventory", label: "Inventory", icon: Package },
  { href: "/admin/feedback", label: "Guest feedback", icon: Star },
  { href: "/admin/welcome-cards", label: "Welcome cards", icon: QrCode },
  { href: "/admin/expenses", label: "Bills & Services", icon: Receipt },
  { href: "/admin/reports", label: "Revenue & Reports", icon: ChartColumn },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data } = useStore();
  const { unread } = useNotifications();
  return (
    <div className="flex h-full flex-col bg-brand-950 text-brand-100">
      <div className="flex items-center gap-2.5 px-5 pt-6 pb-8">
        <div className="flex size-9 items-center justify-center rounded-xl bg-clay-500 font-display text-lg font-bold text-white">
          {data.settings.businessName.slice(0, 1) || "C"}
        </div>
        <div className="leading-tight">
          <p className="font-display text-lg font-semibold text-white">{data.settings.businessName}</p>
          <p className="text-[11px] tracking-wide text-brand-300 uppercase">Rental portal</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-white/10 font-medium text-white"
                  : "text-brand-200/80 hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon className={cn("size-[18px]", active ? "text-clay-400" : "")} />
              {label}
              {href === "/admin/notifications" && unread > 0 && (
                <span className="tnum ml-auto rounded-full bg-clay-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <a
        href="/"
        target="_blank"
        className="mx-3 mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-brand-200/80 hover:bg-white/5 hover:text-white"
      >
        <Globe className="size-[18px]" /> View booking website
      </a>
      <div className="m-3 rounded-xl bg-white/5 p-4">
        <p className="text-[11px] tracking-wide text-brand-300 uppercase">Portfolio</p>
        <p className="mt-1 text-sm text-white">
          {data.properties.filter((p) => p.status === "active").length} active properties
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {data.properties.map((p) => (
            <PropertyDot key={p.id} color={p.color} />
          ))}
        </div>
      </div>
    </div>
  );
}

function PropertyFilter() {
  const { data, propertyFilter, setPropertyFilter } = useStore();
  const current = data.properties.find((p) => p.id === propertyFilter);
  return (
    <label className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white py-1 pr-1 pl-3 text-sm shadow-sm">
      {current ? <PropertyDot color={current.color} /> : <Building2 className="size-4 text-stone-400" />}
      <span className="sr-only">Property</span>
      <select
        value={propertyFilter}
        onChange={(e) => setPropertyFilter(e.target.value)}
        className="max-w-[200px] cursor-pointer bg-transparent py-1 pr-1 text-sm font-medium text-stone-800 focus:outline-none"
      >
        <option value="all">All properties</option>
        {data.properties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { ready, syncError, authOpen } = useStore();
  // `ready` flips after mount, so the date is always the viewer's today (never the build date)
  const dateLabel = ready ? prettyDate(today(), true) : "";

  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-stone-950/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            <button
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="absolute top-5 right-3 z-10 rounded-md p-1.5 text-brand-200 hover:bg-white/10"
            >
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-stone-200 bg-stone-100/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button
            aria-label="Open menu"
            onClick={() => setOpen(true)}
            className="-ml-1 rounded-md p-2 text-stone-600 hover:bg-stone-200 lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <p className="hidden text-sm text-stone-500 sm:block">{dateLabel}</p>
          <div className="ml-auto flex items-center gap-2">
            {ready && (
              <>
                <PropertyFilter />
                <NotificationBell />
              </>
            )}
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {syncError && (
            <div role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              {syncError}
            </div>
          )}
          {authOpen && (
            <div className="mb-4 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-xs text-stone-600">
              The portal has no password yet, so it&apos;s only open on this computer. Set <code>ADMIN_PASSWORD</code> in{" "}
              <code>.env.local</code> before putting the website online.
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

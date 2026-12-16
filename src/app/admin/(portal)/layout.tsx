import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { NotificationsProvider } from "@/lib/notifications";
import { StoreProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "Cozy Homes · Owner portal",
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <StoreProvider>
        <NotificationsProvider>
          <AppShell>{children}</AppShell>
        </NotificationsProvider>
      </StoreProvider>
    </div>
  );
}

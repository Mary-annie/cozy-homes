"use client";

import { useStore } from "@/lib/store";

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-9 w-56 rounded-lg bg-stone-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-stone-200" />
        ))}
      </div>
      <div className="h-72 rounded-xl bg-stone-200" />
    </div>
  );
}

/**
 * Wraps a portal page so it shows a skeleton until the portal data has loaded.
 * The wait happens inside the page, not in AppShell, so Next.js still renders
 * every page segment on the server and can validate it for instant navigation.
 */
export function portalPage(Page: React.ComponentType) {
  function PortalPage() {
    const { ready } = useStore();
    return ready ? <Page /> : <PageSkeleton />;
  }
  PortalPage.displayName = `portalPage(${Page.displayName ?? Page.name})`;
  return PortalPage;
}

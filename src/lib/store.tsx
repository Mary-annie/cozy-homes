"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { normalizeData } from "./normalize";
import { createSeedData, createStarterData, emptyData } from "./seed";
import type { AppData, ID, Property, Settings, WebsiteSettings } from "./types";

type Collection = "properties" | "bookings" | "inventory" | "expenses" | "events" | "feedback";
type ItemOf<C extends Collection> = AppData[C][number];

type Op =
  | { type: "upsert"; collection: Collection; item: { id: ID } }
  | { type: "remove"; collection: Collection; id: ID }
  | { type: "settings"; patch: Partial<Omit<Settings, "website">> & { website?: Partial<WebsiteSettings> } }
  | { type: "replace"; data: AppData };

interface StoreValue {
  data: AppData;
  ready: boolean;
  /** true while the server still holds the demo data */
  demo: boolean;
  /** true when no admin password is set (local development only) */
  authOpen: boolean;
  syncError: string | null;
  /** "all" or a property id – the global property filter */
  propertyFilter: ID | "all";
  setPropertyFilter: (id: ID | "all") => void;
  /** Properties after applying the global filter */
  scopedProperties: Property[];
  scoped: <C extends Collection>(c: C) => AppData[C];
  upsert: <C extends Collection>(c: C, item: ItemOf<C>) => void;
  remove: (c: Collection, id: ID) => void;
  updateSettings: (s: Partial<Omit<Settings, "website">> & { website?: Partial<WebsiteSettings> }) => void;
  replaceAll: (d: AppData) => void;
  resetDemo: () => void;
  clearAll: () => void;
  refresh: () => Promise<void>;
  money: (n: number, opts?: { compact?: boolean }) => string;
  propertyById: (id: ID) => Property | undefined;
}

const StoreContext = createContext<StoreValue | null>(null);

export function newId(prefix: string) {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

const POLL_MS = 15_000;

/**
 * Portal data lives on the server (shared with the public website).
 * Edits are applied here immediately and sent to the server as small
 * operations; the portal polls for changes made elsewhere (e.g. new
 * website bookings) and refreshes when something changed.
 */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const toLogin = useRef(() => {});
  useEffect(() => {
    toLogin.current = () => router.replace(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [router]);
  const [data, setData] = useState<AppData>(() => emptyData());
  const [ready, setReady] = useState(false);
  const [demo, setDemo] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [propertyFilter, setFilterState] = useState<ID | "all">("all");
  const rev = useRef(0);
  const opsSent = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const settingsPatch = useRef<Op & { type: "settings" } | null>(null);
  const settingsTimer = useRef<number | null>(null);

  const fetchData = useCallback(async (force: boolean) => {
    const opsAtStart = opsSent.current;
    const r = await fetch(`/api/admin/data${force ? "" : `?rev=${rev.current}`}`, { cache: "no-store" });
    if (r.status === 401) {
      toLogin.current();
      return;
    }
    if (!r.ok) throw new Error(`Server error ${r.status}`);
    const body = (await r.json()) as { revision: number; changed: boolean; data?: AppData; demo?: boolean; authOpen?: boolean };
    // an edit was sent while we were fetching – this snapshot may not include it; try again next round
    if (opsSent.current !== opsAtStart && !force) return;
    if (body.changed && body.data) {
      rev.current = body.revision;
      setData(normalizeData(body.data));
      setDemo(Boolean(body.demo));
      setAuthOpen(Boolean(body.authOpen));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetchData(true)
      .then(() => {
        if (!alive) return;
        try {
          const f = window.localStorage.getItem("cozy-homes:filter");
          if (f) setFilterState(f);
        } catch {
          /* ignore */
        }
        setReady(true);
      })
      .catch(() => alive && setSyncError("Couldn't load your data from the server. Check that the app is running and refresh."));
    return () => {
      alive = false;
    };
  }, [fetchData]);

  // Pick up changes made elsewhere (website bookings, another device).
  useEffect(() => {
    if (!ready) return;
    const iv = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchData(false)
        .then(() => setSyncError(null))
        .catch(() => setSyncError("Lost connection to the server. Changes will sync when it's back."));
    }, POLL_MS);
    const onFocus = () => fetchData(false).catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener("focus", onFocus);
    };
  }, [ready, fetchData]);

  const send = useCallback(
    (ops: Op[]) => {
      opsSent.current++;
      queue.current = queue.current.then(async () => {
        try {
          const r = await fetch("/api/admin/ops", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ops }),
          });
          if (r.status === 401) {
            toLogin.current();
            return;
          }
          if (!r.ok) throw new Error(String(r.status));
          setSyncError(null);
        } catch {
          setSyncError("A change couldn't be saved to the server. Reloading the latest data…");
          await fetchData(true).catch(() => {});
        }
      });
    },
    [fetchData],
  );

  const setPropertyFilter = useCallback((id: ID | "all") => {
    setFilterState(id);
    try {
      window.localStorage.setItem("cozy-homes:filter", id);
    } catch {
      /* ignore */
    }
  }, []);

  const upsert = useCallback(
    <C extends Collection>(c: C, item: ItemOf<C>) => {
      setData((d) => {
        const list = d[c] as ItemOf<C>[];
        const idx = list.findIndex((x) => x.id === item.id);
        const next = idx === -1 ? [...list, item] : list.map((x) => (x.id === item.id ? item : x));
        return { ...d, [c]: next };
      });
      send([{ type: "upsert", collection: c, item }]);
    },
    [send],
  );

  const remove = useCallback(
    (c: Collection, id: ID) => {
      setData((d) => {
        const next = { ...d, [c]: (d[c] as { id: ID }[]).filter((x) => x.id !== id) } as AppData;
        if (c === "properties") {
          next.bookings = next.bookings.filter((b) => b.propertyId !== id);
          next.inventory = next.inventory.filter((i) => i.propertyId !== id);
          next.expenses = next.expenses.filter((e) => e.propertyId !== id);
          next.feedback = next.feedback.filter((f) => f.propertyId !== id);
        }
        return next;
      });
      if (c === "properties") setFilterState((f) => (f === id ? "all" : f));
      send([{ type: "remove", collection: c, id }]);
    },
    [send],
  );

  const updateSettings = useCallback(
    (patch: Partial<Omit<Settings, "website">> & { website?: Partial<WebsiteSettings> }) => {
      setData((d) => ({
        ...d,
        settings: { ...d.settings, ...patch, website: { ...d.settings.website, ...(patch.website ?? {}) } },
      }));
      // typing in a settings field sends one save after a short pause, not one per key
      const prev = settingsPatch.current?.patch ?? {};
      settingsPatch.current = {
        type: "settings",
        patch: { ...prev, ...patch, website: { ...(prev.website ?? {}), ...(patch.website ?? {}) } },
      };
      if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
      opsSent.current++;
      settingsTimer.current = window.setTimeout(() => {
        const op = settingsPatch.current;
        settingsPatch.current = null;
        if (op) send([op]);
      }, 500);
    },
    [send],
  );

  const replaceAll = useCallback(
    (d: AppData) => {
      const n = normalizeData(d);
      setData(n);
      setFilterState("all");
      setDemo(false);
      send([{ type: "replace", data: n }]);
    },
    [send],
  );

  const resetDemo = useCallback(() => replaceAll(createSeedData()), [replaceAll]);
  const clearAll = useCallback(
    () => replaceAll({ ...createStarterData(), settings: data.settings }),
    [replaceAll, data.settings],
  );
  const refresh = useCallback(() => fetchData(true), [fetchData]);

  const moneyFmt = useMemo(() => {
    const make = (compact: boolean) => {
      try {
        return new Intl.NumberFormat(data.settings.locale || "en-US", {
          style: "currency",
          currency: data.settings.currency || "USD",
          maximumFractionDigits: compact ? 1 : 0,
          notation: compact ? "compact" : "standard",
        });
      } catch {
        return new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
          notation: compact ? "compact" : "standard",
        });
      }
    };
    return { std: make(false), compact: make(true) };
  }, [data.settings.currency, data.settings.locale]);

  const money = useCallback(
    (n: number, opts?: { compact?: boolean }) =>
      (opts?.compact ? moneyFmt.compact : moneyFmt.std).format(Math.round(n)),
    [moneyFmt],
  );

  const scopedProperties = useMemo(
    () =>
      propertyFilter === "all"
        ? data.properties
        : data.properties.filter((p) => p.id === propertyFilter),
    [data.properties, propertyFilter],
  );

  const scoped = useCallback(
    <C extends Collection>(c: C): AppData[C] => {
      if (c === "properties") return scopedProperties as AppData[C];
      if (propertyFilter === "all") return data[c];
      return (data[c] as { propertyId: ID }[]).filter(
        (x) => x.propertyId === propertyFilter,
      ) as AppData[C];
    },
    [data, propertyFilter, scopedProperties],
  );

  const propertyById = useCallback(
    (id: ID) => data.properties.find((p) => p.id === id),
    [data.properties],
  );

  const value: StoreValue = {
    data,
    ready,
    demo,
    authOpen,
    syncError,
    refresh,
    propertyFilter,
    setPropertyFilter,
    scopedProperties,
    scoped,
    upsert,
    remove,
    updateSettings,
    replaceAll,
    resetDemo,
    clearAll,
    money,
    propertyById,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

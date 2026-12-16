import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { normalizeData, normalizeManualPayments, uniqueSlugs } from "../normalize";
import { createStarterData } from "../seed";
import type { AppData, ID, Settings } from "../types";

/**
 * Server-side data store shared by the portal and the public website.
 *
 * Data lives in one JSON file (DATA_DIR/cozy-homes.json, default ./data).
 * All writes go through a single queue so a website booking and a portal
 * edit arriving at the same moment never overwrite each other.
 *
 * To move to a database later (Postgres, Supabase…), re-implement
 * `readStore` / `mutate` with the same signatures.
 */

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), "data"));
const FILE = path.join(DATA_DIR, "cozy-homes.json");

interface StoreFile {
  revision: number;
  updatedAt: string;
  /** small server-only bookkeeping (e.g. registered payment IPN ids) */
  meta: Record<string, string>;
  data: AppData;
}

/*
 * Next.js bundles pages and API routes separately, so this module can be
 * loaded more than once in the same server process. The cache and the write
 * queue therefore live on globalThis, so every copy shares them. The file's
 * modification time is also checked, in case something else changed it.
 */
interface Shared {
  cache: StoreFile | null;
  mtime: number;
  queue: Promise<unknown>;
  /** in-flight creation of the starter file, shared by everyone who finds it missing */
  seeding?: Promise<StoreFile> | null;
}
const g = globalThis as typeof globalThis & { __cozyStore?: Shared };
const shared: Shared = (g.__cozyStore ??= { cache: null, mtime: 0, queue: Promise.resolve() });

async function load(): Promise<StoreFile> {
  let mtime = 0;
  try {
    mtime = (await stat(FILE)).mtimeMs;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  if (shared.cache && mtime && mtime === shared.mtime) return shared.cache;
  if (mtime) {
    const raw = JSON.parse(await readFile(FILE, "utf8")) as Partial<StoreFile>;
    shared.cache = {
      revision: raw.revision ?? 1,
      updatedAt: raw.updatedAt ?? new Date().toISOString(),
      meta: raw.meta ?? {},
      data: normalizeData(raw.data),
    };
    shared.mtime = mtime;
    return shared.cache;
  }
  // A page render reads the store several times in parallel (layout, metadata,
  // page), so many callers can find the file missing at once. Seed it only once.
  shared.seeding ??= seed().finally(() => {
    shared.seeding = null;
  });
  return shared.seeding;
}

async function seed(): Promise<StoreFile> {
  const fresh: StoreFile = {
    revision: 1,
    updatedAt: new Date().toISOString(),
    meta: { seeded: "starter" },
    data: createStarterData(),
  };
  await persist(fresh);
  return fresh;
}

async function persist(f: StoreFile) {
  // owner-only permissions: the file holds guests' names, emails and phone numbers
  await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  // unique per write, so overlapping writes never share (and steal) a temp file
  const tmp = `${FILE}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(f), { encoding: "utf8", mode: 0o600 });
    await rename(tmp, FILE); // atomic replace
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
  shared.cache = f;
  shared.mtime = (await stat(FILE)).mtimeMs;
}

/** Read-only snapshot. Do not mutate the returned object. */
export async function readStore(): Promise<{ revision: number; data: AppData; meta: Record<string, string> }> {
  await shared.queue.catch(() => {});
  const f = await load();
  return { revision: f.revision, data: f.data, meta: f.meta };
}

/**
 * Runs `fn` with exclusive access to a draft copy of the data and saves the result.
 * Whatever `fn` returns is passed through.
 */
export function mutate<T>(fn: (draft: AppData, meta: Record<string, string>) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const f = await load();
    const draft: AppData = structuredClone(f.data);
    const meta = { ...f.meta };
    const result = await fn(draft, meta);
    draft.properties = uniqueSlugs(draft.properties);
    const next: StoreFile = {
      revision: f.revision + 1,
      updatedAt: new Date().toISOString(),
      meta,
      data: draft,
    };
    await persist(next);
    return result;
  };
  const p = shared.queue.then(run, run);
  shared.queue = p.catch(() => {});
  return p;
}

/* ------------------------------------------------------------------ */
/* Operations sent by the portal                                       */
/* ------------------------------------------------------------------ */
type Collection = "properties" | "bookings" | "inventory" | "expenses" | "events" | "feedback";
const COLLECTIONS: Collection[] = ["properties", "bookings", "inventory", "expenses", "events", "feedback"];

export type Op =
  | { type: "upsert"; collection: Collection; item: { id: ID } & Record<string, unknown> }
  | { type: "remove"; collection: Collection; id: ID }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "replace"; data: Partial<AppData> };

export function isValidOp(o: unknown): o is Op {
  if (!o || typeof o !== "object") return false;
  const op = o as Record<string, unknown>;
  switch (op.type) {
    case "upsert":
      return COLLECTIONS.includes(op.collection as Collection) && !!op.item && typeof (op.item as { id?: unknown }).id === "string";
    case "remove":
      return COLLECTIONS.includes(op.collection as Collection) && typeof op.id === "string";
    case "settings":
      return !!op.patch && typeof op.patch === "object";
    case "replace":
      return !!op.data && typeof op.data === "object";
    default:
      return false;
  }
}

export function applyOps(ops: Op[]) {
  return mutate((d, meta) => {
    for (const op of ops) {
      if (op.type === "upsert") {
        const list = d[op.collection] as unknown as { id: ID }[];
        const i = list.findIndex((x) => x.id === op.item.id);
        if (i === -1) list.push(op.item);
        else {
          // keep server-owned website fields the portal may not know about yet
          const prev = list[i] as Record<string, unknown>;
          const merged: Record<string, unknown> = { ...op.item };
          if (op.collection === "bookings") {
            for (const k of ["payment", "reference", "holdExpiresAt", "source", "createdAt"] as const)
              if (merged[k] === undefined && prev[k] !== undefined) merged[k] = prev[k];
            // a newer payment result on the server wins over a stale portal copy
            const sp = prev.payment as { status?: string; lastChecked?: string } | undefined;
            const cp = merged.payment as { status?: string; lastChecked?: string } | undefined;
            if (sp && cp && (sp.lastChecked ?? "") > (cp.lastChecked ?? "")) merged.payment = sp;
          }
          list[i] = merged as { id: ID };
        }
      } else if (op.type === "remove") {
        const coll = op.collection;
        (d[coll] as unknown as { id: ID }[]) = (d[coll] as unknown as { id: ID }[]).filter((x) => x.id !== op.id);
        if (coll === "properties") {
          d.bookings = d.bookings.filter((b) => b.propertyId !== op.id);
          d.inventory = d.inventory.filter((i) => i.propertyId !== op.id);
          d.expenses = d.expenses.filter((e) => e.propertyId !== op.id);
          d.feedback = d.feedback.filter((f) => f.propertyId !== op.id);
        }
      } else if (op.type === "settings") {
        d.settings = {
          ...d.settings,
          ...op.patch,
          website: { ...d.settings.website, ...(op.patch.website ?? {}) },
        };
        d.settings.website.manualPayments = normalizeManualPayments(d.settings.website.manualPayments);
      } else if (op.type === "replace") {
        const n = normalizeData(op.data);
        d.settings = n.settings;
        d.properties = n.properties;
        d.bookings = n.bookings;
        d.inventory = n.inventory;
        d.expenses = n.expenses;
        d.events = n.events;
        d.feedback = n.feedback;
        meta.seeded = "";
      }
    }
    if (ops.some((o) => o.type !== "settings")) meta.seeded = meta.seeded === "demo" ? "demo-edited" : meta.seeded;
    return true;
  });
}

export async function getMeta(key: string): Promise<string | undefined> {
  await shared.queue.catch(() => {});
  return (await load()).meta[key];
}
export function setMeta(key: string, value: string) {
  return mutate((_d, meta) => {
    meta[key] = value;
  });
}

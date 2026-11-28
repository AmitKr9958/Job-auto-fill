/**
 * AI JobPilot Pro 2.0 — company watchlist persistence.
 *
 * Uses chrome.storage.local under the 'company_watchlist' key in the extension.
 * In Node (tests) it falls back to an in-memory Map shim with the same shape.
 */

import type { DiscoveredJob, WatchedCompany } from "./v2-contracts";
import { diffNewRoles } from "./company-intel";

export const COMPANY_WATCHLIST_KEY = "company_watchlist";

type StorageArea = {
  get: (...args: any[]) => any;
  set: (...args: any[]) => any;
};

const memoryStore = new Map<string, any>();

const memoryArea: StorageArea = {
  get(keys: string | string[] | null, callback?: (result: Record<string, any>) => void) {
    const requested = Array.isArray(keys) ? keys : keys ? [keys] : Array.from(memoryStore.keys());
    const result: Record<string, any> = {};
    for (const key of requested) {
      if (memoryStore.has(key)) result[key] = memoryStore.get(key);
    }
    if (typeof callback === "function") callback(result);
    return Promise.resolve(result);
  },
  set(values: Record<string, any>, callback?: () => void) {
    for (const [key, value] of Object.entries(values || {})) memoryStore.set(key, value);
    if (typeof callback === "function") callback();
    return Promise.resolve();
  },
};

/** Resolve the storage area at call time so a test can install chrome late. */
function storageArea(): StorageArea {
  try {
    const area = (globalThis as any)?.chrome?.storage?.local;
    if (area && typeof area.get === "function" && typeof area.set === "function") {
      return area as StorageArea;
    }
  } catch {
    /* no chrome global */
  }
  return memoryArea;
}

async function readValue<T>(key: string): Promise<T | undefined> {
  const area = storageArea();
  return new Promise<T | undefined>((resolve) => {
    let settled = false;
    const finish = (value: any) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const maybePromise = area.get([key], (result: Record<string, any>) => {
        finish(result && result[key]);
      });
      // Chrome also supports promise-style storage access when no callback is
      // supplied; tolerate both styles across browsers/test doubles.
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise
          .then((result: Record<string, any>) => finish(result && result[key]))
          .catch(() => finish(undefined));
      } else if (maybePromise && typeof maybePromise === "object") {
        // Simple test double returning the result object directly.
        finish((maybePromise as Record<string, any>)[key]);
      }
    } catch {
      finish(undefined);
    }
  });
}

async function writeValue<T>(key: string, value: T): Promise<void> {
  const area = storageArea();
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      const maybePromise = area.set({ [key]: value }, finish);
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(finish).catch(finish);
      }
    } catch {
      finish();
    }
  });
  // Keep the shim mirror in sync so readValue's fallback is accurate too.
  memoryStore.set(key, value);
}

function nameKey(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function idList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === "string" && !!id);
}

function sanitize(entry: any): WatchedCompany | null {
  if (!entry || typeof entry !== "object") return null;
  const name = typeof entry.name === "string" ? entry.name.trim() : "";
  if (!name) return null;
  return {
    name,
    addedAt: typeof entry.addedAt === "string" && entry.addedAt
      ? entry.addedAt
      : new Date().toISOString(),
    lastSeenRoleIds: idList(entry.lastSeenRoleIds),
    newRoleIds: idList(entry.newRoleIds),
  };
}

/** Read the watchlist from chrome.storage.local (or the in-memory shim). */
export async function getWatchlist(): Promise<WatchedCompany[]> {
  const raw = await readValue<any>(COMPANY_WATCHLIST_KEY);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: WatchedCompany[] = [];
  for (const item of raw) {
    const entry = sanitize(item);
    if (!entry) continue;
    const key = nameKey(entry.name);
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(entry);
  }
  return cleaned;
}

/** Follow a company. Idempotent (case-insensitive). Returns the new watchlist. */
export async function followCompany(name: string): Promise<WatchedCompany[]> {
  const key = nameKey(name);
  const current = await getWatchlist();
  if (!key || current.some((entry) => nameKey(entry.name) === key)) return current;
  const next: WatchedCompany[] = [
    ...current,
    {
      name: name.trim(),
      addedAt: new Date().toISOString(),
      lastSeenRoleIds: [],
      newRoleIds: [],
    },
  ];
  await writeValue(COMPANY_WATCHLIST_KEY, next);
  return next;
}

/** Unfollow a company (case-insensitive). Returns the new watchlist. */
export async function unfollowCompany(name: string): Promise<WatchedCompany[]> {
  const key = nameKey(name);
  const current = await getWatchlist();
  const next = key ? current.filter((entry) => nameKey(entry.name) !== key) : current;
  if (next.length === current.length) return current;
  await writeValue(COMPANY_WATCHLIST_KEY, next);
  return next;
}

/** True when the company is currently on the watchlist. */
export async function isWatched(name: string): Promise<boolean> {
  const key = nameKey(name);
  if (!key) return false;
  const current = await getWatchlist();
  return current.some((entry) => nameKey(entry.name) === key);
}

/**
 * Pure transform: refresh role snapshots for each watched company.
 * newRoleIds are ids in the current jobs that were not in lastSeenRoleIds;
 * lastSeenRoleIds becomes the current set of role ids for that company.
 * Does not write to storage — callers decide when to persist.
 */
export function refreshWatchlist(
  watched: WatchedCompany[],
  currentJobs: DiscoveredJob[]
): WatchedCompany[] {
  const entries = Array.isArray(watched) ? watched : [];
  const jobs = Array.isArray(currentJobs) ? currentJobs.filter(Boolean) : [];

  return entries.map((entry) => {
    const clean = sanitize(entry) as WatchedCompany;
    const key = nameKey(clean.name);
    const roles = key
      ? jobs.filter((job) => nameKey(job.company) === key && typeof job?.id === "string" && !!job.id)
      : [];
    const currentIds: string[] = [];
    const emitted = new Set<string>();
    for (const job of roles) {
      if (emitted.has(job.id)) continue;
      emitted.add(job.id);
      currentIds.push(job.id);
    }
    return {
      ...clean,
      newRoleIds: diffNewRoles(clean.lastSeenRoleIds, roles),
      lastSeenRoleIds: currentIds,
    };
  });
}

/** Test-only helper: clear the in-memory shim (no-op for real chrome storage). */
export function __resetWatchlistStore(): void {
  memoryStore.delete(COMPANY_WATCHLIST_KEY);
}

/**
 * AI JobPilot Pro 2.0 — saved searches with scheduling and run history.
 *
 * Persistence contract:
 *   chrome.storage.local["saved_searches"] = SavedSearch[]
 *
 * This key is intentionally independent of storage.ts (which uses
 * chrome.storage.sync). Nothing here mutates shared/v1 storage keys.
 * When `chrome` is absent (Node/unit tests) an in-memory shim with the
 * same get/set callback shape is used instead.
 */

import type { SavedSearch, SearchQuery } from "./v2-contracts";

/** Documented storage key: localStorage-style value holding SavedSearch[]. */
export const SAVED_SEARCHES_STORAGE_KEY = "saved_searches";

/** Maximum number of run records kept per saved search. */
export const MAX_RUN_HISTORY = 50;

interface MiniStorageArea {
  get(keys: string[], callback: (items: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, callback?: () => void): void;
}

/** Module-local fallback store (used only when chrome.storage.local is unavailable). */
const memoryStore: Record<string, unknown> = {};

function localArea(): MiniStorageArea {
  const c: any = typeof chrome !== "undefined" ? chrome : undefined;
  if (c && c.storage && c.storage.local && typeof c.storage.local.get === "function") {
    return c.storage.local as MiniStorageArea;
  }
  return {
    get(keys, callback) {
      const items: Record<string, unknown> = {};
      for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(memoryStore, key)) {
          items[key] = memoryStore[key];
        }
      }
      callback(items);
    },
    set(items, callback) {
      Object.assign(memoryStore, items);
      if (callback) callback();
    },
  };
}

function readAll(): Promise<SavedSearch[]> {
  return new Promise((resolve) => {
    localArea().get([SAVED_SEARCHES_STORAGE_KEY], (items) => {
      const value = items && items[SAVED_SEARCHES_STORAGE_KEY];
      resolve(Array.isArray(value) ? (value as SavedSearch[]) : []);
    });
  });
}

function writeAll(searches: SavedSearch[]): Promise<void> {
  return new Promise((resolve) => {
    localArea().set({ [SAVED_SEARCHES_STORAGE_KEY]: searches }, () => resolve());
  });
}

let fallbackIdCounter = 0;

/** Stable unique id: prefers crypto.randomUUID, falls back to a time + counter + random id. */
export function makeId(): string {
  const c: any = typeof globalThis !== "undefined" ? (globalThis as any).crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  fallbackIdCounter += 1;
  return `ss-${Date.now().toString(36)}-${fallbackIdCounter.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** All saved searches (empty array when nothing has been stored yet). */
export async function getSavedSearches(): Promise<SavedSearch[]> {
  return readAll();
}

/** One saved search by id, or null when not found. */
export async function getSavedSearch(id: string): Promise<SavedSearch | null> {
  const searches = await readAll();
  return searches.find((s) => s && s.id === id) || null;
}

/**
 * Create or update a saved search.
 * Generated: id, createdAt (create only), updatedAt (always).
 * Supplying an existing `id` updates that record in place instead of creating a duplicate.
 */
export async function saveSavedSearch(
  search: Partial<SavedSearch> & { name: string; query: SearchQuery }
): Promise<SavedSearch> {
  const searches = await readAll();
  const now = new Date().toISOString();
  const index = search.id ? searches.findIndex((s) => s && s.id === search.id) : -1;
  const existing = index >= 0 ? searches[index] : null;

  const record: SavedSearch = {
    id: existing ? existing.id : makeId(),
    name: search.name,
    query: search.query,
    createdAt: (existing && existing.createdAt) || now,
    updatedAt: now,
    schedule: {
      enabled: false,
      intervalHours: 24,
      nextRun: null,
      ...(existing && existing.schedule ? existing.schedule : {}),
      ...(search.schedule ? search.schedule : {}),
    },
    runHistory: Array.isArray(search.runHistory)
      ? search.runHistory.slice(-MAX_RUN_HISTORY)
      : existing && Array.isArray(existing.runHistory)
        ? [...existing.runHistory].slice(-MAX_RUN_HISTORY)
        : [],
  };

  if (index >= 0) searches[index] = record;
  else searches.push(record);
  await writeAll(searches);
  return record;
}

/** Delete a saved search by id. No-op when the id is absent. */
export async function deleteSavedSearch(id: string): Promise<void> {
  const searches = await readAll();
  await writeAll(searches.filter((s) => !(s && s.id === id)));
}

/** Append a run to runHistory (most recent 50 kept). Returns the updated record or null. */
export async function recordSearchRun(
  id: string,
  jobCount: number,
  newCount: number
): Promise<SavedSearch | null> {
  const searches = await readAll();
  const index = searches.findIndex((s) => s && s.id === id);
  if (index < 0) return null;

  const now = new Date().toISOString();
  const current = searches[index];
  const updated: SavedSearch = {
    ...current,
    updatedAt: now,
    runHistory: [
      ...(Array.isArray(current.runHistory) ? current.runHistory : []),
      {
        runAt: now,
        jobCount: Number.isFinite(jobCount) ? jobCount : 0,
        newCount: Number.isFinite(newCount) ? newCount : 0,
      },
    ].slice(-MAX_RUN_HISTORY),
  };
  searches[index] = updated;
  await writeAll(searches);
  return updated;
}

/** Enabled searches whose nextRun is at or before `now` (invalid/missing nextRun is skipped). */
export async function getDueSearches(now: Date | string | number = new Date()): Promise<SavedSearch[]> {
  const raw = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const nowMs = Number.isFinite(raw) ? raw : Date.now();
  const searches = await readAll();
  const due: SavedSearch[] = [];
  for (const s of searches) {
    if (!s || !s.schedule || s.schedule.enabled !== true || !s.schedule.nextRun) continue;
    const t = new Date(s.schedule.nextRun).getTime();
    if (Number.isFinite(t) && t <= nowMs) due.push(s);
  }
  return due;
}

/** Set the next scheduled run (ISO string or null). Returns the updated record or null. */
export async function updateNextRun(id: string, nextIso: string | null): Promise<SavedSearch | null> {
  const searches = await readAll();
  const index = searches.findIndex((s) => s && s.id === id);
  if (index < 0) return null;

  const current = searches[index];
  const updated: SavedSearch = {
    ...current,
    updatedAt: new Date().toISOString(),
    schedule: {
      enabled: current.schedule ? current.schedule.enabled : false,
      intervalHours: current.schedule ? current.schedule.intervalHours : 24,
      nextRun: nextIso,
    },
  };
  searches[index] = updated;
  await writeAll(searches);
  return updated;
}

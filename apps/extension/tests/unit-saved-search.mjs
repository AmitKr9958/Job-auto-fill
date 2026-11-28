/**
 * Unit tests for AI JobPilot Pro 2.0 saved-search + analytics.
 * Bundles both TypeScript modules with esbuild, then asserts in plain Node
 * (no chrome global — the in-memory storage shim must work).
 * Run directly: node tests/unit-saved-search.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-v2-unit-"));

async function bundle(entry) {
  const outfile = path.join(outDir, entry.replace(/\.ts$/, ".mjs"));
  await build({
    entryPoints: [path.join(root, "src", "lib", entry)],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "es2021",
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href + `?v=${Date.now()}`);
}

const saved = await bundle("saved-search.ts");
const analytics = await bundle("analytics.ts");

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log("PASS  " + name);
  } catch (error) {
    results.push(false);
    console.log("FAIL  " + name + " — " + (error && error.message ? error.message : String(error)));
  }
}

const query = { titles: ["Data Analyst"], skills: ["SQL"], sources: ["naukri"] };
const noNaN = (value) => !JSON.stringify(value).includes("NaN");

await test("saved-search: makeId is unique and chrome is absent in Node", () => {
  assert.equal(typeof globalThis.chrome, "undefined");
  const a = saved.makeId();
  const b = saved.makeId();
  assert.ok(typeof a === "string" && a.length > 0);
  assert.notEqual(a, b);
});

await test("saved-search: save/get/list/delete with generated id and timestamps", async () => {
  const created = await saved.saveSavedSearch({ name: "Analyst watch", query });
  assert.ok(created.id);
  assert.ok(created.createdAt);
  assert.ok(created.updatedAt);
  assert.equal(created.name, "Analyst watch");
  assert.deepEqual(created.query, query);
  assert.equal(created.schedule.enabled, false);
  assert.deepEqual(created.runHistory, []);

  const fetched = await saved.getSavedSearch(created.id);
  assert.equal(fetched.name, "Analyst watch");
  assert.deepEqual(fetched.query, query);
  const all = await saved.getSavedSearches();
  assert.ok(all.some((s) => s.id === created.id));

  await saved.deleteSavedSearch(created.id);
  assert.equal(await saved.getSavedSearch(created.id), null);
});

await test("saved-search: getDueSearches filters enabled + nextRun <= now, updateNextRun changes due state", async () => {
  const now = new Date();
  const past = new Date(now.getTime() - 60_000).toISOString();
  const future = new Date(now.getTime() + 3_600_000).toISOString();

  const due = await saved.saveSavedSearch({
    name: "due-now",
    query,
    schedule: { enabled: true, intervalHours: 24, nextRun: past },
  });
  const futureOne = await saved.saveSavedSearch({
    name: "later",
    query,
    schedule: { enabled: true, intervalHours: 24, nextRun: future },
  });
  const disabled = await saved.saveSavedSearch({
    name: "disabled",
    query,
    schedule: { enabled: false, intervalHours: 24, nextRun: past },
  });
  const never = await saved.saveSavedSearch({ name: "never", query });

  const dueNow = await saved.getDueSearches(now);
  assert.ok(dueNow.some((s) => s.id === due.id));
  assert.ok(!dueNow.some((s) => s.id === futureOne.id));
  assert.ok(!dueNow.some((s) => s.id === disabled.id));
  assert.ok(!dueNow.some((s) => s.id === never.id));

  const futureNow = new Date(now.getTime() + 7_200_000);
  const dueLater = await saved.getDueSearches(futureNow);
  assert.ok(dueLater.some((s) => s.id === futureOne.id));

  await saved.updateNextRun(due.id, future);
  assert.ok(!(await saved.getDueSearches(now)).some((s) => s.id === due.id));
  assert.equal((await saved.getSavedSearch(due.id)).schedule.nextRun, future);
});

await test("saved-search: runHistory append capped at 50 newest entries", async () => {
  const s = await saved.saveSavedSearch({ name: "history", query });
  for (let i = 0; i < 55; i++) {
    await saved.recordSearchRun(s.id, i, i % 3);
  }
  const updated = await saved.getSavedSearch(s.id);
  assert.equal(updated.runHistory.length, 50);
  assert.equal(updated.runHistory[0].jobCount, 5);
  assert.equal(updated.runHistory[49].jobCount, 54);
  assert.equal(updated.runHistory[49].newCount, 0);
  assert.ok(updated.runHistory.every((r) => typeof r.runAt === "string"));
  assert.equal(await saved.recordSearchRun("missing-id", 1, 1), null);
});

await test("analytics: empty input returns zeroes with no NaN", () => {
  const empty = analytics.computeAnalytics([]);
  assert.equal(empty.totalApplications, 0);
  assert.equal(empty.responseRate, 0);
  assert.ok(Object.values(empty.byStatus).every((v) => v === 0));
  assert.equal(empty.conversion.length, 4);
  assert.ok(empty.conversion.every((c) => c.rate === 0 && Number.isFinite(c.rate)));
  assert.equal(empty.weeklyActivity.length, 8);
  assert.ok(empty.weeklyActivity.every((w) => w.applied === 0 && Number.isFinite(w.applied)));
  assert.deepEqual(empty.topSources, []);
  assert.ok(noNaN(empty));
});

await test("analytics: sample applications produce finite rates, weekly buckets and top sources", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  const make = (id, status, daysAgo, source, extra = {}) => ({
    id,
    job: { title: "Analyst", company: "Acme", location: "Remote", url: "https://example.test/" + id, source, description: "" },
    resume: { id: "r1", title: "Master", isMaster: true },
    status,
    statusHistory: [],
    notes: [],
    followUpDates: [],
    createdAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
    updatedAt: now.toISOString(),
    ...extra,
  });
  const apps = [
    make("a1", "prepared", 1, "Naukri"),
    make("a2", "submitted", 3, "Indeed"),
    make("a3", "submission_confirmed", 5, "Naukri"),
    make("a4", "interview_scheduled", 8, "LinkedIn"),
    make("a5", "offer_received", 40, "Naukri"),
    make("a6", "rejected", 2, "Naukri", {
      statusHistory: [{ from: "interview_scheduled", to: "rejected", timestamp: now.toISOString() }],
    }),
  ];

  const result = analytics.computeAnalytics(apps, now);
  assert.equal(result.totalApplications, 6);
  assert.equal(result.byStatus.offer_received, 1);
  assert.equal(result.byStatus.prepared, 1);
  assert.deepEqual(result.conversion.map((c) => c.from + "->" + c.to), [
    "saved->applied",
    "applied->screening",
    "screening->interview",
    "interview->offer",
  ]);
  // Cumulative stage counts: saved=6, applied=5, screening=4, interview=3, offer=1.
  assert.deepEqual(result.conversion.map((c) => c.rate), [0.8333, 0.8, 0.75, 0.3333]);
  assert.equal(result.responseRate, 0.6667);
  assert.ok(result.responseRate > 0 && result.responseRate <= 1);
  assert.equal(result.weeklyActivity.length, 8);
  assert.ok(result.weeklyActivity.every((w) => Number.isInteger(w.applied) && w.applied >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(w.week)));
  assert.equal(result.weeklyActivity.reduce((sum, w) => sum + w.applied, 0), 6);
  assert.equal(result.topSources[0].source, "Naukri");
  assert.equal(result.topSources[0].count, 4);
  assert.ok(noNaN(result));
});

await test("analytics: funnelStages lists the five pipeline statuses in order", () => {
  assert.deepEqual(analytics.funnelStages(), ["saved", "applied", "screening", "interview", "offer"]);
});

const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} checks passed`);
process.exitCode = passed === results.length ? 0 : 1;

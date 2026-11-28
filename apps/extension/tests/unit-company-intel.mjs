/**
 * Unit checks for company-intel and company-watchlist.
 * Bundles the TS sources with esbuild (a project dependency), asserts grounded
 * behaviour only, prints PASS/FAIL per check and an N/M summary.
 */
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import os from "os";
import { fileURLToPath, pathToFileURL } from "url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const results = [];

const check = async (name, fn) => {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log("PASS  " + name);
  } catch (e) {
    results.push({ name, passed: false, detail: e.message });
    console.log("FAIL  " + name + " — " + e.message);
  }
};

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-company-intel-"));
const bundle = async (entry) => {
  const out = path.join(outDir, entry.replace(/\.ts$/, ".mjs"));
  await build({
    entryPoints: [path.join(root, "src/lib", entry)],
    outfile: out,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "es2021",
  });
  return import(pathToFileURL(out).href);
};

const intel = await bundle("company-intel.ts");
const watch = await bundle("company-watchlist.ts");

const job = (overrides = {}) => ({
  id: "j1",
  title: "Power BI Developer",
  company: "Acme Corp",
  url: "https://boards.greenhouse.io/acme/jobs/1",
  source: "greenhouse",
  sourceLabel: "Greenhouse",
  description: "A grounded job description.",
  directCompanyApply: false,
  expired: false,
  discoveredAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

await check("buildCompanyIntel: recruiter is always null, even with evidence", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [job()], {
    careerPage: "https://acme.com/careers",
    industry: "Software",
  });
  assert.equal(result.recruiter, null);
  assert.ok(!result.evidence.some((line) => /recruiter/i.test(line)));
});

await check("buildCompanyIntel: no invented careerPage without evidence", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [job()]);
  assert.equal(result.careerPage, null);
  assert.equal(result.careerPageVerified, false);
  assert.deepEqual(result.evidence, []);
});

await check("buildCompanyIntel: rejects a supplied career URL for another company", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [job()], {
    careerPage: "https://totally-unrelated.example/careers",
  });
  assert.equal(result.careerPage, null);
});

await check("buildCompanyIntel: accepts a matching supplied career URL, unverified by default", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [job()], {
    careerPage: "https://careers.acme.com/openings",
  });
  assert.equal(result.careerPage, "https://careers.acme.com/openings");
  assert.equal(result.careerPageVerified, false);
  assert.ok(result.evidence.some((line) => line.includes("careers.acme.com")));
});

await check("buildCompanyIntel: explicit verified flag sets careerPageVerified", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [job()], {
    careerPage: "https://acme.com/careers",
    careerPageVerified: true,
  });
  assert.equal(result.careerPageVerified, true);
});

await check("buildCompanyIntel: uses direct-company-apply URL on the official domain", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [
    job({ id: "j2", directCompanyApply: true, url: "https://www.acme.com/careers/123" }),
  ]);
  assert.equal(result.careerPage, "https://www.acme.com/careers/123");
  assert.equal(result.careerPageVerified, false);
});

await check("buildCompanyIntel: rejects direct-apply URL hosted on an ATS domain", () => {
  const result = intel.buildCompanyIntel("Acme Corp", [
    job({ directCompanyApply: true, url: "https://boards.greenhouse.io/acme/jobs/9" }),
  ]);
  assert.equal(result.careerPage, null);
});

await check("buildCompanyIntel: openRoles are company-scoped; evidence lists supplied facts only", () => {
  const jobs = [
    job({ id: "a1", company: "Acme Corp" }),
    job({ id: "a2", company: "acme corp" }),
    job({ id: "b1", company: "Beta Ltd", title: "Data Analyst" }),
  ];
  const result = intel.buildCompanyIntel("Acme Corp", jobs, {
    industry: "Software",
    location: "Delhi NCR",
    department: "Analytics",
  });
  assert.deepEqual(result.openRoles.map((j) => j.id), ["a1", "a2"]);
  assert.equal(result.industry, "Software");
  assert.equal(result.location, "Delhi NCR");
  assert.equal(result.department, "Analytics");
  assert.ok(result.evidence.includes("Industry: Software"));
  assert.ok(result.evidence.includes("Location: Delhi NCR"));
  assert.ok(result.evidence.includes("Department: Analytics"));
  assert.ok(!result.evidence.some((line) => /salary|recruiter/i.test(line)));
});

await check("inferDepartment: conservative keyword map", () => {
  assert.equal(intel.inferDepartment("Senior Power BI Developer"), "Analytics/BI");
  assert.equal(intel.inferDepartment("Data Analyst"), "Data");
  assert.equal(intel.inferDepartment("Software Engineer"), "Engineering");
  assert.equal(intel.inferDepartment("Data Engineer"), "Data");
  assert.equal(intel.inferDepartment("QA Engineer"), "QA");
});

await check("inferDepartment: unknown or empty title returns null", () => {
  assert.equal(intel.inferDepartment("Wizard of Oz"), null);
  assert.equal(intel.inferDepartment(""), null);
  assert.equal(intel.inferDepartment(null), null);
});

await check("diffNewRoles: only new ids, in order, deduplicated", () => {
  const jobs = [job({ id: "a" }), job({ id: "b" }), job({ id: "a" }), job({ id: "c" })];
  assert.deepEqual(intel.diffNewRoles(["a"], jobs), ["b", "c"]);
  assert.deepEqual(intel.diffNewRoles(["a", "b", "c"], jobs), []);
});

await check("watchlist: storage key and empty initial state", async () => {
  watch.__resetWatchlistStore();
  assert.equal(watch.COMPANY_WATCHLIST_KEY, "company_watchlist");
  assert.deepEqual(await watch.getWatchlist(), []);
  assert.equal(await watch.isWatched("Acme Corp"), false);
});

await check("watchlist: follow is persisted, case-insensitive and idempotent", async () => {
  watch.__resetWatchlistStore();
  const first = await watch.followCompany("Acme Corp");
  assert.equal(first.length, 1);
  assert.equal(first[0].name, "Acme Corp");
  assert.deepEqual(first[0].lastSeenRoleIds, []);
  assert.deepEqual(first[0].newRoleIds, []);
  assert.equal(await watch.isWatched("acme corp"), true);
  const again = await watch.followCompany("ACME CORP");
  assert.equal(again.length, 1);
  assert.deepEqual(await watch.getWatchlist(), first);
});

await check("watchlist: unfollow removes the company", async () => {
  watch.__resetWatchlistStore();
  await watch.followCompany("Acme Corp");
  await watch.followCompany("Beta Ltd");
  const remaining = await watch.unfollowCompany("acme corp");
  assert.deepEqual(remaining.map((c) => c.name), ["Beta Ltd"]);
  assert.equal(await watch.isWatched("Acme Corp"), false);
  assert.deepEqual(await watch.getWatchlist(), remaining);
});

await check("watchlist: refreshWatchlist updates newRoleIds and lastSeenRoleIds", async () => {
  watch.__resetWatchlistStore();
  await watch.followCompany("Acme Corp");
  const watched = await watch.getWatchlist();
  watched[0].lastSeenRoleIds = ["a"];
  const jobs = [
    job({ id: "a", company: "Acme Corp" }),
    job({ id: "b", company: "Acme Corp" }),
    job({ id: "other", company: "Beta Ltd" }),
  ];
  const updated = await watch.refreshWatchlist(watched, jobs);
  assert.deepEqual(updated[0].newRoleIds, ["b"]);
  assert.deepEqual(updated[0].lastSeenRoleIds, ["a", "b"]);
  assert.deepEqual(watched[0].lastSeenRoleIds, ["a"], "input must not be mutated");
});

await check("watchlist: second refresh with same jobs clears newRoleIds", async () => {
  watch.__resetWatchlistStore();
  await watch.followCompany("Acme Corp");
  const jobs = [job({ id: "a" }), job({ id: "b" })];
  const first = await watch.refreshWatchlist(await watch.getWatchlist(), jobs);
  const second = await watch.refreshWatchlist(first, jobs);
  assert.deepEqual(second[0].newRoleIds, []);
  assert.deepEqual(second[0].lastSeenRoleIds, ["a", "b"]);
});

const passed = results.filter((r) => r.passed).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

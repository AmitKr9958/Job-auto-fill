/**
 * Offline unit tests for the 2.0 discovery layer.
 * Bundles the TS modules with esbuild and asserts pure behavior only.
 * Run: node tests/unit-job-discovery.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-discovery-"));

async function bundle(entry) {
  const out = path.join(outDir, entry.replace(/\.ts$/, ".mjs"));
  await build({
    entryPoints: [path.join(root, "src/lib", entry)],
    outfile: out,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "es2021",
  });
  return import(pathToFileURL(out).href + "?t=" + Date.now());
}

const sources = await bundle("job-sources.ts");
const discovery = await bundle("job-discovery.ts");

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log("PASS  " + name);
  } catch (e) {
    results.push({ name, passed: false, detail: e.message });
    console.log("FAIL  " + name + " — " + e.message);
  }
}

const EXPECTED_IDS = [
  "linkedin-public", "company-careers", "ats-boards", "manual-import",
  "naukri", "indeed", "wellfound", "glassdoor", "foundit", "instahyre",
  "cutshort", "hirist",
];
const SCRAPE_ONLY = ["naukri", "indeed", "wellfound", "glassdoor", "foundit", "instahyre", "cutshort", "hirist"];
const byId = (id) => sources.SOURCES.find((s) => s.id === id);

const mkJob = (overrides = {}, sourceId = "company-careers") =>
  sources.normalizeJob(
    {
      title: "Data Analyst",
      company: "Acme",
      url: "https://acme.example/jobs/1",
      description: "SQL and Power BI, 5 years experience",
      location: "Delhi",
      salary: "1200000",
      postedAt: new Date().toISOString(),
      workMode: "hybrid",
      employmentType: "Full-time",
      ...overrides,
    },
    sourceId
  );

await test("SOURCES: all 12 adapters present with complete capability records", () => {
  assert.deepEqual(sources.SOURCES.map((s) => s.id), EXPECTED_IDS);
  for (const s of sources.SOURCES) {
    assert.ok(s.label && s.notes, "missing label/notes for " + s.id);
    assert.equal(typeof s.requiresAuth, "boolean");
    assert.equal(s.respectsRobots, true);
  }
});

await test("SOURCES: mode flags are correct", () => {
  assert.equal(byId("linkedin-public").mode, "permitted-automation");
  assert.equal(byId("company-careers").mode, "company-page");
  assert.equal(byId("ats-boards").mode, "company-page");
  assert.equal(byId("manual-import").mode, "user-assisted-import");
  for (const id of SCRAPE_ONLY) assert.equal(byId(id).mode, "user-assisted-import", id);
});

await test("SOURCES: user-assisted-only sites explicitly disclaim scraping", () => {
  for (const id of SCRAPE_ONLY) {
    assert.match(byId(id).notes, /never scrapes/i, id);
  }
  assert.match(byId("linkedin-public").notes, /no crawling/i);
  assert.match(byId("ats-boards").notes, /no background crawling/i);
});

await test("normalizeJob: id is stable across key order and whitespace", () => {
  const a = sources.normalizeJob({ title: "Data Analyst", company: "Acme", url: "https://x/j/1" }, "manual-import");
  const b = sources.normalizeJob({ url: "https://x/j/1", company: " Acme ", jobTitle: " Data Analyst " }, "manual-import");
  assert.ok(a && b);
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, sources.normalizeJob({ title: "Data Engineer", company: "Acme", url: "https://x/j/1" }, "manual-import").id);
  assert.match(a.id, /^job_[0-9a-f]{8}$/);
});

await test("normalizeJob: tolerates alternate and nested shapes", () => {
  const job = sources.normalizeJob(
    {
      job: {
        jobTitle: "Backend Engineer",
        companyName: "Beta Labs",
        jobUrl: "https://beta.example/careers/42",
        jobDescription: "Java and Spring Boot, 4 years",
        city: "Bengaluru",
        ctc: "8 LPA",
        datePosted: "2026-11-20",
        lastDate: "2026-12-20",
        workplaceType: "Remote",
        jobType: "Full-time",
      },
    },
    "company-careers"
  );
  assert.ok(job);
  assert.equal(job.title, "Backend Engineer");
  assert.equal(job.company, "Beta Labs");
  assert.equal(job.url, "https://beta.example/careers/42");
  assert.equal(job.location, "Bengaluru");
  assert.equal(job.salary, "8 LPA");
  assert.equal(job.workMode, "remote");
  assert.equal(job.employmentType, "Full-time");
  assert.equal(job.deadline, "2026-12-20");
  assert.equal(job.directCompanyApply, true);
});

await test("normalizeJob: rejects records with no identifying evidence", () => {
  assert.equal(sources.normalizeJob(null, "manual-import"), null);
  assert.equal(sources.normalizeJob({}, "manual-import"), null);
  assert.equal(sources.normalizeJob({ title: "Only a title" }, "manual-import"), null);
  assert.equal(sources.normalizeJob([], "manual-import"), null);
});

await test("normalizeJob: never invents verification or direct-apply claims", () => {
  const plain = sources.normalizeJob({ title: "T", company: "C", url: "https://x" }, "naukri");
  assert.equal(plain.directCompanyApply, false);
  assert.equal(plain.verifiedCompanyPage, undefined);
  assert.equal(plain.location, undefined);
  assert.equal(plain.salary, undefined);
  const evidenced = sources.normalizeJob(
    { title: "T", company: "C", url: "https://x", verifiedCompanyPage: "https://c.example/careers" },
    "manual-import"
  );
  assert.equal(evidenced.verifiedCompanyPage, "https://c.example/careers");
});

await test("parseUserImport: accepts JSON arrays and {jobs:[...]} wrappers", () => {
  const json = JSON.stringify([
    { title: "Analyst", company: "Acme", url: "https://acme/j/1" },
    { jobTitle: "Engineer", companyName: "Beta", jobUrl: "https://beta/j/2" },
  ]);
  const parsed = sources.parseUserImport(json, "naukri");
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].source, "naukri");
  assert.equal(parsed[1].title, "Engineer");
  assert.equal(sources.parseUserImport(JSON.stringify({ jobs: parsed }), "indeed").length, 2);
  assert.deepEqual(sources.parseUserImport("   "), []);
});

await test("parseUserImport: accepts pipe-delimited lines and skips headers", () => {
  const text = "Title | Company | URL\nData Analyst | Acme | https://acme/j/1\nBackend Engineer | Beta | https://beta/j/2\nbroken line with no pipe";
  const parsed = sources.parseUserImport(text);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, "Data Analyst");
  assert.equal(parsed[0].company, "Acme");
  assert.equal(parsed[1].url, "https://beta/j/2");
  assert.equal(parsed[0].source, "manual-import");
});

await test("dedupeJobs: removes duplicate ids and prefers the richer record", () => {
  const thin = mkJob({ description: "" });
  const rich = mkJob({ description: "SQL Power BI 5 years", location: "Delhi" });
  assert.equal(thin.id, rich.id);
  const out = discovery.dedupeJobs([thin, rich, mkJob({ title: "Other" })]);
  assert.equal(out.length, 2);
  assert.equal(out[0].description, "SQL Power BI 5 years");
  assert.equal(new Set(out.map((j) => j.id)).size, 2);
});

await test("filterJobsByQuery: titles, skills and location are required when asked", () => {
  const jobs = [mkJob(), mkJob({ title: "Backend Engineer", description: "Java", location: "Mumbai" })];
  const q = { titles: ["analyst"], skills: ["power bi"], location: "delhi", company: "", sources: [] };
  assert.equal(discovery.filterJobsByQuery(jobs, q).length, 1);
  assert.equal(discovery.filterJobsByQuery(jobs, { ...q, skills: ["rust"] }).length, 0);
  assert.equal(discovery.filterJobsByQuery(jobs, { ...q, location: "Pune" }).length, 0);
});

await test("filterJobsByQuery: missing salary never passes a salary filter", () => {
  const noSalary = mkJob({ salary: undefined });
  const withSalary = mkJob({ salary: "1200000" });
  assert.equal(discovery.filterJobsByQuery([noSalary], { minSalary: 500000, sources: [] }).length, 0);
  assert.equal(discovery.filterJobsByQuery([withSalary], { minSalary: 500000, sources: [] }).length, 1);
  assert.equal(discovery.filterJobsByQuery([withSalary], { maxSalary: 100000, sources: [] }).length, 0);
});

await test("filterJobsByQuery: workMode and employmentType exclude unknowns", () => {
  const job = mkJob();
  const unknown = mkJob({ workMode: undefined, title: "Unknown Mode" });
  assert.equal(discovery.filterJobsByQuery([job], { workMode: "hybrid", sources: [] }).length, 1);
  assert.equal(discovery.filterJobsByQuery([job], { workMode: "remote", sources: [] }).length, 0);
  assert.equal(discovery.filterJobsByQuery([unknown], { workMode: "remote", sources: [] }).length, 0);
  assert.equal(discovery.filterJobsByQuery([job], { workMode: "any", sources: [] }).length, 1);
  assert.equal(discovery.filterJobsByQuery([job], { employmentType: "full-time", sources: [] }).length, 1);
  assert.equal(discovery.filterJobsByQuery([job], { employmentType: "intern", sources: [] }).length, 0);
});

await test("filterJobsByQuery: experience and postedWithinDays use evidence only", () => {
  const job = mkJob();
  assert.equal(discovery.filterJobsByQuery([job], { minExperience: 3, sources: [] }).length, 1);
  assert.equal(discovery.filterJobsByQuery([job], { minExperience: 10, sources: [] }).length, 0);
  assert.equal(discovery.filterJobsByQuery([mkJob({ description: "SQL" })], { minExperience: 3, sources: [] }).length, 0);
  assert.equal(discovery.filterJobsByQuery([job], { postedWithinDays: 7, sources: [] }).length, 1);
  assert.equal(discovery.filterJobsByQuery([mkJob({ postedAt: "2020-01-01" })], { postedWithinDays: 7, sources: [] }).length, 0);
  assert.equal(discovery.filterJobsByQuery([mkJob({ postedAt: undefined })], { postedWithinDays: 7, sources: [] }).length, 0);
});

await test("markExpired: deadline only, never postedAt", () => {
  const now = new Date("2026-11-28T12:00:00");
  const old = mkJob({ deadline: "2020-01-01", postedAt: "2020-01-01" });
  const future = mkJob({ deadline: "2026-12-20", postedAt: "2020-01-01" });
  const noDeadline = mkJob({ deadline: undefined, postedAt: "2020-01-01" });
  const today = mkJob({ deadline: "2026-11-28" });
  const out = discovery.markExpired([old, future, noDeadline, today], now);
  assert.equal(out[0].expired, true);
  assert.equal(out[1].expired, false);
  assert.equal(out[2].expired, false);
  assert.equal(out[3].expired, false);
});

await test("discoverJobs: combines, filters, dedupes, marks expired and discloses sources", async () => {
  const raw = {
    title: "Data Analyst", company: "Acme", url: "https://acme/j/1",
    description: "SQL Power BI 5 years", location: "Delhi", salary: "1200000",
    postedAt: new Date().toISOString(), deadline: "2020-01-01",
  };
  const result = await discovery.discoverJobs(
    { titles: ["analyst"], skills: [], sources: [] },
    {
      imports: [sources.normalizeJob(raw, "naukri")],
      onPage: [sources.normalizeJob(raw, "linkedin-public")],
    }
  );
  assert.equal(result.jobs.length, 1);
  assert.equal(result.jobs[0].expired, true);
  assert.equal(result.sources.length, 12);
  assert.ok(result.notes.some((n) => /user-assisted/i.test(n)), "notes must explain user-assisted sources");
  assert.ok(result.notes.some((n) => /Naukri/.test(n)));
  assert.ok(result.notes.some((n) => /no crawling/i.test(n)));
});

await test("discoverJobs: requested user-assisted sources are reported, never contacted", async () => {
  const result = await discovery.discoverJobs(
    { titles: [], skills: [], sources: ["naukri", "linkedin-public", "bogus-source"] },
    {}
  );
  assert.deepEqual(result.sources.map((s) => s.id), ["linkedin-public", "naukri"]);
  assert.ok(result.notes.some((n) => /user-assisted-import only/.test(n)));
  assert.ok(result.notes.some((n) => /Unknown source/.test(n)));
  assert.equal(result.jobs.length, 0);
});

const passed = results.filter((r) => r.passed).length;
const total = results.length;
console.log(`${passed}/${total} checks passed`);
if (passed !== total) process.exit(1);

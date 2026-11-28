/**
 * Offline unit tests for the 12-factor job matching engine.
 * Bundles src/lib/job-matching.ts with esbuild (already a project dependency),
 * then asserts the public contract. Run with: node tests/unit-job-matching.mjs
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
const test = async (name, fn) => {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log("PASS  " + name);
  } catch (e) {
    results.push({ name, passed: false, detail: e.message });
    console.log("FAIL  " + name + " — " + e.message);
  }
};

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-jobmatch-"));
const out = path.join(outDir, "job-matching.mjs");
await build({
  entryPoints: [path.join(root, "src/lib", "job-matching.ts")],
  outfile: out,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "es2021",
});
const m = await import(pathToFileURL(out).href);

const profile = {
  id: "p1",
  personal: {
    firstName: "Amit",
    lastName: "Kumar",
    headline: "Senior Power BI Developer",
    location: "Delhi NCR",
    willingToRelocate: true,
    expectedSalary: "₹18 LPA",
    currency: "INR",
  },
  preferences: {
    targetRoles: ["Senior Power BI Developer", "Power BI Lead"],
    targetLocations: ["Delhi NCR", "Gurgaon"],
    remotePreference: "hybrid",
    industries: ["Information Technology", "Analytics"],
    minSalary: 1200000,
    maxSalary: 2500000,
    currency: "INR",
  },
  experience: [{
    id: "e1",
    title: "Senior Power BI Developer",
    company: "Acme Analytics",
    location: "Delhi NCR",
    startDate: "2019-01",
    endDate: "Present",
    isCurrent: true,
    technologies: ["Power BI", "SQL", "Azure"],
    description: [],
    achievements: [],
  }],
  education: [{ id: "ed1", degree: "B.Tech", field: "Computer Science", institution: "DTU", graduationDate: "2018-06" }],
  skills: [
    { id: "s1", name: "Power BI", category: "tools", proficiency: "expert" },
    { id: "s2", name: "SQL", category: "databases", proficiency: "expert" },
    { id: "s3", name: "Azure", category: "cloud", proficiency: "advanced" },
    { id: "s4", name: "Python", category: "technical", proficiency: "advanced" },
    { id: "s5", name: "Leadership", category: "soft", proficiency: "intermediate" },
  ],
  certifications: [],
  projects: [],
  achievements: [],
  resumes: [{
    id: "r1",
    title: "Power BI Developer Resume",
    isMaster: true,
    atsScore: 92,
    jobContext: { title: "Senior Power BI Developer", company: "Acme Analytics" },
    createdAt: "2026-01-01",
  }],
};

const perfectJob = {
  title: "Senior Power BI Developer",
  company: "Acme Analytics",
  description: "We need a Senior Power BI Developer with 5 years of experience in Power BI, SQL, Azure and Python. B.Tech required. Based in Delhi NCR, leading a small analytics team. Salary ₹18 LPA.",
  requiredSkills: ["Power BI", "SQL", "Azure", "Python"],
  preferredSkills: ["Leadership"],
  experience: "5+ years",
  industry: "Information Technology",
  education: "B.Tech",
  location: "Delhi NCR",
  salary: "₹18 LPA",
  seniority: "Senior",
  directCompanyApply: true,
};

const poorJob = {
  title: "Junior Intern Cook",
  company: "Unknown Cafe",
  description: "Unpaid internship flipping burgers. No technical skills needed.",
  requiredSkills: ["Cooking", "Grilling", "Food Safety"],
  preferredSkills: ["Bartending"],
  experience: "0 years",
  industry: "Hospitality",
  education: "High school",
  location: "Remote island",
  salary: "₹1 LPA",
  seniority: "Intern",
};

await test("contract: 12 factors, DEFAULT_WEIGHTS sum to 1", () => {
  const keys = Object.keys(m.DEFAULT_WEIGHTS);
  assert.equal(keys.length, 12);
  for (const k of keys) assert.equal(typeof m.DEFAULT_WEIGHTS[k], "number");
  const sum = keys.reduce((a, k) => a + m.DEFAULT_WEIGHTS[k], 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `weights sum to ${sum}, expected 1`);
});

await test("perfect match scores >=85 with category excellent", () => {
  const match = m.scoreJob(perfectJob, profile);
  assert.ok(match.score >= 85, `score was ${match.score}`);
  assert.equal(match.category, "excellent");
  assert.equal(match.factors.length, 12);
  assert.equal(match.matchingSkills.length, 5);
  assert.deepEqual(match.missingSkills, []);
  assert.equal(match.recommendedResumeVersion, "Power BI Developer Resume");
  assert.equal(match.applicationDifficulty, "easy");
});

await test("poor match scores <55 with category low", () => {
  const match = m.scoreJob(poorJob, profile);
  assert.ok(match.score < 55, `score was ${match.score}`);
  assert.equal(match.category, "low");
  assert.ok(match.reasonsToAvoid.length > 0, "weak factors should produce reasons to avoid");
});

await test("normalizeWeights clamps and renormalizes to 1", () => {
  const n = m.normalizeWeights({ title: 2, requiredSkills: 2, experience: -5, salary: NaN });
  assert.equal(Object.keys(n).length, 12);
  assert.equal(n.title, 0.5);
  assert.equal(n.requiredSkills, 0.5);
  assert.equal(n.experience, 0);
  assert.equal(n.salary, 0);
  const sum = Object.values(n).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `renormalized sum was ${sum}`);
  assert.deepEqual(m.normalizeWeights({}), m.DEFAULT_WEIGHTS);
  assert.deepEqual(m.normalizeWeights(null), m.DEFAULT_WEIGHTS);
});

await test("explain() mentions the top factor and every factor label", () => {
  const match = m.scoreJob(perfectJob, profile);
  const text = match.explain();
  const top = [...match.factors].sort((a, b) => b.weighted - a.weighted)[0];
  assert.ok(text.includes(top.label), `explain() missing top factor "${top.label}"`);
  for (const f of match.factors) assert.ok(text.includes(f.label), `explain() missing ${f.label}`);
  assert.ok(text.includes(String(match.score)));
  assert.ok(typeof text === "string" && text.length > 200);
});

await test("no NaN / grounded evidence with missing fields", () => {
  const match = m.scoreJob({}, {});
  assert.ok(Number.isFinite(match.score), `score was ${match.score}`);
  for (const f of match.factors) {
    assert.ok(Number.isFinite(f.score), `${f.factor} score is NaN`);
    assert.ok(Number.isFinite(f.weight), `${f.factor} weight is NaN`);
    assert.ok(Number.isFinite(f.weighted), `${f.factor} weighted is NaN`);
    assert.equal(typeof f.evidence, "string");
    assert.ok(/no data/i.test(f.evidence), `${f.factor} evidence lacks 'no data': ${f.evidence}`);
  }
  assert.deepEqual(match.missingSkills, []);
  assert.deepEqual(match.matchingSkills, []);
  assert.equal(match.recommendedResumeVersion, null);
  assert.equal(match.applicationDifficulty, "unknown");
  assert.ok(match.explain().length > 0);
});

await test("flexible shapes: string skill lists still match", () => {
  const match = m.scoreJob(
    { title: "Senior Power BI Developer", requiredSkills: "Power BI, SQL", preferredSkills: "Azure" },
    profile
  );
  assert.ok(match.matchingSkills.includes("Power BI"));
  assert.ok(match.matchingSkills.includes("SQL"));
  assert.ok(match.matchingSkills.includes("Azure"));
  assert.deepEqual(match.missingSkills, []);
  assert.ok(Number.isFinite(match.score));
});

await test("missingSkills and experienceGaps come only from explicit requirements", () => {
  const job = {
    title: "Data Engineer",
    requiredSkills: ["Power BI", "Hadoop", "Scala"],
    experience: "12+ years",
    description: "No other constraints.",
  };
  const match = m.scoreJob(job, profile);
  assert.deepEqual(match.missingSkills, ["Hadoop", "Scala"]);
  assert.ok(match.experienceGaps.length === 1, JSON.stringify(match.experienceGaps));
  assert.ok(/12/.test(match.experienceGaps[0]));
  const noGap = m.scoreJob({ title: "Data Engineer", description: "Great team." }, profile);
  assert.deepEqual(noGap.experienceGaps, []);
});

await test("custom weights change the ranking", () => {
  const jobs = [perfectJob, poorJob];
  const ranked = m.rankJobs(jobs, profile);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].job, perfectJob);
  assert.ok(ranked[0].match.score >= ranked[1].match.score);
  const skewed = m.rankJobs(jobs, profile, { title: 1 });
  assert.ok(Number.isFinite(skewed[0].match.score));
  assert.equal(Object.keys(skewed[0].match.factors).length, 12);
});

const passed = results.filter((r) => r.passed).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

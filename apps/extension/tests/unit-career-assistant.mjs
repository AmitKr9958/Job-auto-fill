/**
 * Offline unit tests for the 2.0 career assistant + interview prep modules.
 * Bundles the TypeScript sources with esbuild, then asserts behaviour.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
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

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-career-"));
const bundle = async (entry) => {
  const out = path.join(outDir, entry.replace(".ts", ".mjs"));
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

const career = await bundle("career-assistant.ts");
const prep = await bundle("interview-prep.ts");

const INTENT_CASES = [
  ["find_jobs", "find me jobs"],
  ["apply_today", "apply today"],
  ["companies_hiring", "which companies are hiring"],
  ["higher_salary", "find higher salary jobs"],
  ["compare_jobs", "compare two jobs"],
  ["explain_match", "explain the match for this job"],
  ["missing_skills", "what skills am I missing"],
  ["improve_resume", "improve my resume"],
  ["interview_prep", "prepare for my interview"],
  ["generate_questions", "generate 8 questions for this role"],
  ["learning_plan", "make a 4 week learning plan"],
  ["analyze_performance", "analyze my application performance"],
  ["help", "help"],
];

for (const [expected, phrase] of INTENT_CASES) {
  await test(`parseIntent: "${phrase}" -> ${expected}`, () => {
    const parsed = career.parseIntent(phrase);
    assert.equal(parsed.intent, expected);
    assert.ok(parsed.confidence >= 0 && parsed.confidence <= 1, "confidence within 0..1");
    assert.equal(typeof parsed.params, "object");
    assert.ok(parsed.params !== null);
    assert.equal(parsed.grounded, true);
  });
}

await test("parseIntent: extracts role, company, jobId, skill, weeks and count", () => {
  const parsed = career.parseIntent("find jobs for a Power BI Developer at Acme jobId=j-123 with SQL, 3 weeks, 5 questions");
  assert.equal(parsed.intent, "find_jobs");
  assert.match((parsed.params.role || "").toLowerCase(), /power bi developer/);
  assert.match((parsed.params.company || "").toLowerCase(), /acme/);
  assert.equal(parsed.params.jobId, "j-123");
  assert.ok(parsed.params.weeks, "weeks extracted");
  assert.ok(parsed.params.count, "count extracted");
});

await test("groundedAnswer with empty ctx invents nothing", () => {
  for (const [, phrase] of INTENT_CASES) {
    const answer = career.groundedAnswer(career.parseIntent(phrase), {});
    assert.ok(typeof answer === "string" && answer.length > 10, "non-empty answer for " + phrase);
    assert.ok(!/Acme|Google|Microsoft|Amazon|100% guaranteed|certified recruiter/i.test(answer), "no fabricated entity in " + phrase);
    assert.ok(/Missing:|No local|No resume|No match|No application|No job|No profile|I cannot|Supported requests/i.test(answer), "explicit missing-data statement for " + phrase);
  }
});

await test("groundedAnswer uses only supplied jobs and scores", () => {
  const ctx = {
    jobs: [
      { id: "j1", title: "Power BI Developer", company: "LocalCo", description: "Build Power BI dashboards with SQL.", url: "https://example.test/j1", source: "manual", directCompanyApply: true, expired: false },
      { id: "j2", title: "Gardener", company: "OtherCo", description: "Tend plants.", expired: false },
    ],
    profile: { personal: { headline: "Power BI Developer" }, skills: [{ name: "SQL" }] },
    matches: { j1: { score: 91 } },
  };
  const answer = career.groundedAnswer(career.parseIntent("find me jobs"), ctx);
  assert.match(answer, /Power BI Developer/);
  assert.match(answer, /match score 91\/100/);
  assert.ok(!answer.includes("Gardener"), "irrelevant job filtered out");
  assert.ok(!answer.includes("OtherCo"));
});

await test("askCareerAssistant falls back when aiGenerate throws", async () => {
  const ctx = {
    jobs: [{ id: "j1", title: "Power BI Developer", company: "LocalCo", description: "Power BI and SQL", expired: false }],
    profile: { personal: { headline: "Power BI Developer" }, skills: [{ name: "SQL" }] },
  };
  const answer = await career.askCareerAssistant("find me jobs", ctx, async () => {
    throw new Error("provider exploded");
  });
  assert.ok(answer.startsWith(career.GROUNDING_MARKER), "grounding marker is first");
  assert.match(answer, /Power BI Developer/);
  assert.ok(!answer.includes("provider exploded"), "no error text leaked");
  const direct = career.groundedAnswer(career.parseIntent("find me jobs"), ctx);
  assert.equal(answer, career.GROUNDING_MARKER + "\n" + direct, "grounded answer returned unchanged");
});

await test("askCareerAssistant uses AI only for wording and keeps the marker", async () => {
  const ctx = {
    jobs: [{ id: "j1", title: "Power BI Developer", company: "LocalCo", description: "Power BI and SQL", expired: false }],
    profile: { personal: { headline: "Power BI Developer" }, skills: [{ name: "SQL" }] },
  };
  let system = "";
  let user = "";
  const answer = await career.askCareerAssistant("find me jobs", ctx, async (s, u) => {
    system = s;
    user = u;
    return "  Here are the jobs: Power BI Developer at LocalCo.  ";
  });
  assert.ok(answer.startsWith(career.GROUNDING_MARKER));
  assert.match(answer, /Here are the jobs/);
  assert.match(system, /Never add|Never include API keys/i);
  assert.ok(!user.includes("sk-"), "no secret-like token in prompt");
});

await test("generateQuestions: every question references a job keyword with evidence", () => {
  const job = {
    title: "Power BI Developer",
    description: "Build Power BI dashboards and write DAX queries over SQL data.",
    requiredSkills: ["Power BI", "DAX"],
  };
  const profile = { skills: [{ name: "Power BI", proficiency: "advanced" }] };
  const questions = prep.generateQuestions(job, profile);
  assert.equal(questions.length, 8);
  const keywords = ["power bi", "dax", "sql", "dashboards", "queries", "data", "build", "write"];
  for (const q of questions) {
    assert.ok(q.question.length > 10, "question present");
    assert.ok(keywords.some((k) => q.question.toLowerCase().includes(k)), "question cites a job keyword: " + q.question);
    assert.match(q.why, /appears in|listed in your profile skills/);
    assert.match(q.why, /"[^"]+"/, "why quotes specific evidence");
  }
  assert.ok(questions.some((q) => /advanced/.test(q.why)), "why cites profile proficiency evidence");
});

await test("learningPlan covers every supplied skill", () => {
  const skills = ["SQL", "DAX", "Python", "Power BI"];
  const plan = prep.learningPlan(skills, 2);
  assert.equal(plan.length, 2);
  const covered = plan.map((w) => [w.focus, ...w.tasks].join(" ")).join(" ").toLowerCase();
  for (const skill of skills) {
    assert.ok(covered.includes(skill.toLowerCase()), "plan covers " + skill);
  }
  for (const week of plan) {
    assert.ok(week.week >= 1 && week.week <= 2);
    assert.ok(week.focus.length > 0);
    assert.ok(week.tasks.length > 0);
    for (const task of week.tasks) assert.ok(!/udemy|coursera|youtube|book|course|link/i.test(task), "no invented resources");
  }
  assert.deepEqual(prep.learningPlan([], 4), []);
});

await test("interviewChecklist is grounded in the job and profile", () => {
  const items = prep.interviewChecklist(
    { title: "Power BI Developer", description: "Power BI dashboards and DAX.", requiredSkills: ["Power BI"] },
    { skills: [{ name: "Power BI", proficiency: "advanced" }], experience: [{ title: "Analyst" }] }
  );
  assert.ok(items.length >= 3);
  assert.ok(items.some((i) => /Power BI/.test(i)));
  assert.ok(items.some((i) => /Analyst/.test(i)));
});

const passed = results.filter((r) => r.passed).length;
fs.mkdirSync(path.join(__dirname, "results"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "results/unit-career-assistant.json"), JSON.stringify(results, null, 2));
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

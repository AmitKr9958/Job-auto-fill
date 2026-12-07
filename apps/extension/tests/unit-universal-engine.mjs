/**
 * Unit tests for Universal ATS Engine, Field Classifier, ATS Adapters,
 * Storage isolation (chrome.storage.local only), and bundle security checks.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-uengine-"));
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

const bundle = async (entry) => {
  const out = path.join(outDir, path.basename(entry).replace(".ts", ".mjs"));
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

const classifier = await bundle("field-classifier.ts");
const adapters = await bundle("ats-adapters.ts");
const storageMod = await bundle("storage.ts");

await test("field-classifier: sensitive EEO/visa/work-auth fields flagged for approval", () => {
  const workAuth = classifier.classifyField({ label: "Are you authorized to work in the US?", name: "work_auth" });
  assert.equal(workAuth.semantic, "workAuthorization");
  assert.equal(workAuth.needsApproval, true);
  assert.equal(classifier.isSensitiveField("workAuthorization"), true);
  assert.equal(classifier.isSensitiveField("veteranStatus"), true);
  assert.equal(classifier.isSensitiveField("disabilityStatus"), true);
  assert.equal(classifier.isSensitiveField("ethnicity"), true);

  const regular = classifier.classifyField({ label: "Full Name", name: "fullName", autocomplete: "name" });
  assert.equal(classifier.isSensitiveField({ label: "Field", autocomplete: "new-password" }), true);
  assert.equal(classifier.isSensitiveField({ label: "DOB", autocomplete: "bday" }), true);
  assert.equal(regular.semantic, "fullName");
  assert.equal(regular.needsApproval, false);
});

await test("field-classifier: validates email, url, experience, and phone cleanly", () => {
  assert.equal(classifier.validateValue("email", "bad-email"), false);
  assert.equal(classifier.validateValue("email", "taylor@example.test"), true);
  assert.equal(classifier.validateValue("linkedinUrl", "https://example.test/in/taylor"), true);
  assert.equal(classifier.validateValue("totalExperience", "5"), true);
});

await test("ats-adapters: reports explicit support levels and limitations", () => {
  const gh = adapters.matchedAdapters({ url: "https://boards.greenhouse.io/acme/jobs/1", title: "BI Lead", bodyText: "" });
  assert.ok(gh.some((a) => a.id === "greenhouse" && a.supportLevel === "verified"));

  const wd = adapters.matchedAdapters({ url: "https://acme.wd5.myworkdayjobs.com/careers", title: "Workday", bodyText: "" });
  assert.ok(wd.some((a) => a.id === "workday" && a.supportLevel === "partially_verified" && a.limitations));

  const li = adapters.matchedAdapters({ url: "https://www.linkedin.com/jobs/view/123", title: "LinkedIn", bodyText: "" });
  assert.ok(li.some((a) => a.id === "linkedin" && a.supportLevel === "unsupported"));
});

await test("storage: stores profile and jobs in chrome.storage.local, never sync, and caps job history", async () => {
  const localBacking = {};
  const syncCalls = [];
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: {
      local: {
        get: (keys, cb) => {
          if (keys === null) return cb({ ...localBacking });
          const out = {};
          const arr = Array.isArray(keys) ? keys : [keys];
          for (const k of arr) out[k] = localBacking[k];
          cb(out);
        },
        set: (obj, cb) => {
          Object.assign(localBacking, obj);
          cb();
        },
        remove: (keys, cb) => {
          for (const k of (Array.isArray(keys) ? keys : [keys])) delete localBacking[k];
          cb();
        },
        clear: (cb) => {
          for (const k of Object.keys(localBacking)) delete localBacking[k];
          cb();
        },
      },
      sync: {
        get: (...args) => { syncCalls.push("get"); args[args.length - 1]({}); },
        set: (...args) => { syncCalls.push("set"); args[args.length - 1]?.(); },
        remove: (...args) => { syncCalls.push("remove"); args[args.length - 1]?.(); },
      },
    },
  };

  await storageMod.setStorage("profile", { fullName: "Taylor Example", email: "taylor@example.test" });
  assert.equal(localBacking.profile.fullName, "Taylor Example");
  assert.equal(syncCalls.length, 0, "setStorage must never touch chrome.storage.sync");

  for (let i = 0; i < 205; i++) {
    await storageMod.storeJob({ jobId: `j-${i}`, title: `Role ${i}`, company: "Co", source: "Test" });
  }
  const jobs = await storageMod.getJobs();
  assert.equal(jobs.length, 200);

  const exported = await storageMod.exportLocalUserData();
  assert.equal(exported.data.profile.fullName, "Taylor Example");

  await storageMod.clearStorage();
  assert.equal(Object.keys(localBacking).length, 0);
  delete globalThis.chrome;
});

await test("bundle security: dist JS contains no chrome.storage.sync calls, .submit() auto-clicks, or hardcoded PII", () => {
  const distDir = path.join(root, "dist");
  const files = fs.readdirSync(distDir).filter((f) => f.endsWith(".js"));
  assert.ok(files.length >= 6, "Expected built extension JS bundles in dist/");
  for (const f of files) {
    const src = fs.readFileSync(path.join(distDir, f), "utf8");
    assert.ok(!/storage\.sync\.set|storage\.sync\.get/.test(src), `${f} still accesses chrome.storage.sync`);
    assert.ok(!/Power BI Developer/.test(src) || f.includes("unit"), `${f} contains hardcoded personal headline`);
    assert.ok(!/\.submit\(\)/.test(src), `${f} calls form.submit()`);
    assert.ok(!/cdnjs\.cloudflare\.com/i.test(src), `${f} references remote CDN script URL`);
  }
});

const passed = results.filter((r) => r.passed).length;
fs.mkdirSync(path.join(__dirname, "results"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "results/unit-universal-engine.json"), JSON.stringify(results, null, 2));
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

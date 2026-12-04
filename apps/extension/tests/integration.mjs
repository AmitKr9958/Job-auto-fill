/**
 * Real integration tests against the unpacked extension running in Edge
 * (Chromium). Drives Chrome DevTools Protocol; no mocked browser APIs.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { CDP } from "./cdp-client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 9224;
const FIXTURES = "http://127.0.0.1:8765/";
const results = [];
const consoleErrors = [];

function check(name, condition, detail = "") {
  results.push({ name, passed: !!condition, detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const c = await CDP.connect(PORT);
c.on((msg) => {
  if (msg.method === "Runtime.exceptionThrown") {
    consoleErrors.push("exception: " + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text));
  }
  if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
    consoleErrors.push("log: " + msg.params.entry.text);
  }
});

let extensionId = null;

try {
  // ── Extension pages ──────────────────────────────────────────────────────
  const popupTarget = await c.newPage("about:blank");
  await sleep(400);
  const popupInfo = (await c.targets()).find((t) => t.targetId === popupTarget);

  // Discover the extension id from console logs produced by the service worker.
  const logText = fs.existsSync("C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log")
    ? fs.readFileSync("C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log", "utf8")
    : "";
  const idMatch = logText.match(/chrome-extension:\/\/([a-p]{32})\/background\.js/);
  check("Extension service worker started", !!idMatch, idMatch ? `id=${idMatch[1]}` : "no SW log line");
  extensionId = idMatch?.[1] || null;

  if (extensionId) {
    const popupUrl = `chrome-extension://${extensionId}/popup.html`;
    const popupId = await c.newPage(popupUrl);
    await sleep(1200);
    const ps = await c.attach(popupId);
    await c.send("Runtime.enable", {}, ps);
    await c.send("Log.enable", {}, ps);
    const popupState = await c.evaluate(ps, `(() => ({
      title: document.title,
      rootChildren: document.querySelector('#root')?.children.length || 0,
      text: document.body.innerText.slice(0, 300),
      hasChromeRuntime: !!chrome.runtime?.id
    }))()`);
    check("Popup page loads and renders React", popupState.rootChildren > 0 && /JobPilot/i.test(popupState.text), JSON.stringify(popupState));
    check("Popup has chrome.runtime access", popupState.hasChromeRuntime === true);

    const sideId = await c.newPage(`chrome-extension://${extensionId}/side_panel.html`);
    await sleep(1200);
    const ss = await c.attach(sideId);
    await c.send("Runtime.enable", {}, ss);
    const sideState = await c.evaluate(ss, `(() => ({
      rootChildren: document.querySelector('#root')?.children.length || 0,
      text: document.body.innerText.slice(0, 300)
    }))()`);
    check("Side panel page loads and renders", sideState.rootChildren > 0, JSON.stringify(sideState));

    // ── Message routing from an extension page through the service worker ──
    const msgTest = await c.evaluate(ps, `(async () => {
      const r = await chrome.runtime.sendMessage({ type: 'JOBPILOT_GET_ALL_JOBS' });
      return { type: r?.type, success: r?.success, isArray: Array.isArray(r?.data) };
    })()`);
    check("Background message routing (JOBPILOT_GET_ALL_JOBS)", msgTest.type === "JOBS_FETCHED" && msgTest.success === true, JSON.stringify(msgTest));

    // ── ATS fixtures ────────────────────────────────────────────────────────
    const profile = {
      fullName: "Taylor Example", email: "taylor@example.test", phone: "+1 202 555 0147",
      location: "Sample City", currentDesignation: "Senior Power BI Developer",
      currentCompany: "Example Analytics", totalExperience: 7, relevantExperience: 7,
      education: "B.Sc. Statistics", linkedInUrl: "https://example.test/profile", noticePeriod: "30 days",
      expectedSalary: "2500000", workAuthorization: "Yes", coverLetter: "Synthetic test cover letter."
    };

    for (const file of ["greenhouse.html", "lever.html", "workday.html", "generic.html"]) {
      const tId = await c.newPage(FIXTURES + file);
      await sleep(900);
      const session = await c.attach(tId);
      await c.send("Runtime.enable", {}, session);
      await c.send("Log.enable", {}, session);
      await c.evaluate(session, `window.__jobpilot_test_submitted = false; document.querySelector('form')?.addEventListener('submit', function(){ window.__jobpilot_test_submitted = true; });`);

      const injected = await c.evaluate(session, `(() => ({
        tagged: document.querySelectorAll('[data-jobpilot-field-id]').length,
        totalInputs: document.querySelectorAll('input:not([type=hidden]),select,textarea').length,
        title: document.title
      }))()`);
      check(`${file}: fixture loaded with form fields`, injected.totalInputs > 0, JSON.stringify(injected));

      // Ask the service worker to ask this specific tab (avoids active-tab ambiguity in headless).
      const detectResult = await c.evaluate(ps, `(async () => {
        const tabs = await chrome.tabs.query({ url: '${FIXTURES + file}' });
        if (!tabs.length) return { error: 'tab not found' };
        return await chrome.tabs.sendMessage(tabs[0].id, { type: 'JOBPILOT_DETECT' });
      })()`);
      check(`${file}: job posting detected`, detectResult?.detected === true && !!detectResult?.data?.title, JSON.stringify(detectResult)?.slice(0, 200));

      const fieldsResult = await c.evaluate(ps, `(async () => {
        const tabs = await chrome.tabs.query({ url: '${FIXTURES + file}' });
        const r = await chrome.tabs.sendMessage(tabs[0].id, { type: 'JOBPILOT_DETECT_FIELDS' });
        return { count: r?.data?.length || 0, success: r?.success, names: (r?.data || []).map(f => f.name) };
      })()`);
      check(`${file}: form field detection`, fieldsResult.success === true && fieldsResult.count > 0, `${fieldsResult.count} fields`);

      const taggedCheck = await c.evaluate(session, `(() => ({
        tagged: document.querySelectorAll('[data-jobpilot-field-id]').length,
        total: document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea').length
      }))()`);
      check(`${file}: content script injected & fields tagged`, taggedCheck.tagged > 0 && taggedCheck.tagged === taggedCheck.total, JSON.stringify(taggedCheck));

      const autoResult = await c.evaluate(ps, `(async () => {
        const tabs = await chrome.tabs.query({ url: '${FIXTURES + file}' });
        const tabId = tabs[0].id;
        const profile = ${JSON.stringify(profile)};
        const fr = await chrome.tabs.sendMessage(tabId, { type: 'JOBPILOT_DETECT_FIELDS' });
        const fields = fr?.data || [];
        const mappings = [];
        for (const f of fields) {
          const key = f.name;
          if (key && key !== 'other' && profile[key] !== undefined && profile[key] !== null) {
            mappings.push({ fieldId: f.id, fieldName: key, value: profile[key] });
          }
        }
        const r = await chrome.tabs.sendMessage(tabId, { type: 'JOBPILOT_AUTOFILL', mappings });
        return { ...r, mappings: mappings.length };
      })()`);
      check(`${file}: assisted autofill applied`, autoResult.filledFields > 0, JSON.stringify(autoResult));

      const domState = await c.evaluate(session, `(() => {
        const vals = {};
        document.querySelectorAll('input:not([type=file]),textarea,select').forEach(el => {
          let v = el.value;
          if (el.type === 'checkbox' || el.type === 'radio') v = el.checked ? 'CHECKED:' + el.value : '';
          if (v) vals[el.getAttribute('name') || el.id || el.getAttribute('aria-label')] = v;
        });
        const submitted = window.__jobpilot_test_submitted === true;
        return { vals, submitted };
      })()`);
      check(`${file}: values present in DOM`, Object.keys(domState.vals).length > 0, JSON.stringify(domState.vals));
      check(`${file}: no form submission triggered`, domState.submitted === false);

      if (file === "greenhouse.html") {
        await sleep(500);
        // Re-check in page context: dynamic field must have been tagged by the observer/detector.
        const dynCheck = await c.evaluate(session, `(() => {
          const el = document.querySelector('#expected_salary');
          return { exists: !!el, tagged: el?.hasAttribute('data-jobpilot-field-id') || false };
        })()`);
        check("Greenhouse: dynamically loaded field detected", dynCheck.exists && dynCheck.tagged, JSON.stringify(dynCheck));
      }

      if (file === "workday.html") {
        await c.evaluate(session, `document.getElementById('addDynamic').click()`);
        await sleep(700);
        const dynCheck = await c.evaluate(session, `(() => {
          const el = document.querySelector('[name="expectedSalary"]');
          return { exists: !!el, tagged: el?.hasAttribute('data-jobpilot-field-id') || false };
        })()`);
        check("Workday: dynamically added field detected after re-scan", dynCheck.exists && dynCheck.tagged, JSON.stringify(dynCheck));
      }
    }

    check("No uncaught JS errors during integration run", consoleErrors.length === 0, consoleErrors.slice(0, 5).join(" | "));
  } else {
    check("Extension discovery", false, "extension id not found; skipping page tests");
  }
} catch (error) {
  check("Integration harness completed", false, error.message);
} finally {
  const outDir = path.join(__dirname, "results");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "integration.json"), JSON.stringify({ results, consoleErrors }, null, 2));
  const passed = results.filter((r) => r.passed).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  c.close();
  process.exit(results.every((r) => r.passed) ? 0 : 1);
}

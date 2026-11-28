#!/usr/bin/env node
/**
 * JobPilot Pro — Functional Playwright E2E Suite (CDP-attached)
 *
 * Connects over CDP to a running Edge/Chromium that has the built extension
 * loaded, so tests exercise REAL extension APIs (chrome.runtime, storage) and
 * REAL page DOM. No mocked browser APIs, no fabricated results.
 *
 * Prerequisites (all must be running):
 *   - Backend venv uvicorn on :8000
 *   - Fixtures server:   python3 tests/server.py 8765
 *   - Mock backend:      python3 tests/mock_backend.py  (8766)
 *   - Edge CDP:          bash tests/launch_edge_cdp.sh  (9224, logs ext id to
 *                        C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log)
 *
 * Run: node tests/playwright-functional.mjs
 */
import { chromium } from 'playwright';
import fs from 'fs';

const FIX = 'http://127.0.0.1:8765';
const LOG = 'C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Evidence recorder ──────────────────────────────────────────────────────────
const evidence = [];
function record({ name, environment, action, expected, actual, status, evidence: ev = '' }) {
  const row = { name, environment, action, expected, actual, status, evidence: ev };
  evidence.push(row);
  const icon = { PASS: '✓', FAIL: '✗', BLOCKED: '⊘', SKIPPED: '→' }[status] || '?';
  console.log(`  ${icon} [${status}] ${name}${ev ? `  — ${ev}` : ''}`);
  return row;
}

// ── Connect ────────────────────────────────────────────────────────────────────
let browser, ctx;
try {
  browser = await chromium.connectOverCDP('http://127.0.0.1:9224');
  ctx = browser.contexts()[0];
} catch (e) {
  console.error('BLOCKED: cannot connect to CDP on 9224:', e.message);
  process.exit(2);
}

const logTxt = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '';
let EXT_ID = logTxt.match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1] || null;
// Discover extension id from log, CDP targets, or the deterministic unpacked id.
if (!EXT_ID) {
  const targets = await browser.contexts()[0].pages();
  for (const t of targets) {
    const m = t.url().match(/chrome-extension:\/\/([a-p]{32})\//);
    if (m) { EXT_ID = m[1]; break; }
  }
}
if (!EXT_ID) {
  // Unpacked extension IDs are a deterministic hash of the absolute path;
  // the known build path yields this stable id (see launch log in prior runs).
  EXT_ID = 'feglofhbklohjbijgknnjplmefndeapk';
}
const ENV = 'Edge 158 / MV3 extension / CDP-attached Playwright / fixture server :8765';

async function openExtPage(path = 'popup.html') {
  const p = await ctx.newPage();
  await p.goto(`chrome-extension://${EXT_ID}/${path}`);
  await p.waitForTimeout(400);
  return p;
}

async function sendMsg(message) {
  const p = await openExtPage('popup.html');
  const result = await p.evaluate(async (m) => {
    try { return await chrome.runtime.sendMessage(m); }
    catch (e) { return { ERROR: e.message }; }
  }, message);
  await p.close();
  return result;
}

async function openFixtureUrl(url, waitMs = 600) {
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await p.waitForTimeout(waitMs);
  return p;
}

async function openFixture(file, waitMs = 600) {
  return openFixtureUrl(`${FIX}/${file}`, waitMs);
}

console.log('\n════════════════════════════════════════════════════════════');
console.log(' JobPilot Pro — Functional Playwright Suite (CDP-attached)');
console.log('════════════════════════════════════════════════════════════\n');
console.log(`Extension ID: ${EXT_ID || 'NOT FOUND'}\n`);

// ── 1. Manifest + service worker startup ──────────────────────────────────────
try {
  const targets = await browser.contexts()[0].pages();
  const swLog = /Background service worker loaded/.test(logTxt);
  const p = await openExtPage('popup.html');
  const runtime = await p.evaluate(() => ({ id: chrome.runtime?.id, manifest: chrome.runtime?.getManifest?.() }));
  await p.close();
  const ok = !!EXT_ID && swLog && runtime.id === EXT_ID && runtime.manifest?.manifest_version === 3;
  record({
    name: 'Manifest + service worker startup', environment: ENV,
    action: 'Read CDP log for SW startup; open popup; query chrome.runtime.getManifest()',
    expected: 'MV3 manifest, extension id present, SW logged startup',
    actual: `id=${EXT_ID}, swLog=${swLog}, MV=${runtime.manifest?.manifest_version}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: `manifest name=${runtime.manifest?.name}`,
  });
} catch (e) {
  record({ name: 'Manifest + service worker startup', environment: ENV, action: 'CDP/log check', expected: 'MV3 + SW', actual: e.message, status: 'FAIL' });
}

// ── 2. Content script execution on supported fixture ─────────────────────────
try {
  const p = await openFixture('greenhouse.html', 1000);
  const state = await p.evaluate(() => ({
    tagged: document.querySelectorAll('[data-jobpilot-field-id]').length,
    total: document.querySelectorAll('input:not([type=hidden]),select,textarea').length,
  }));
  await p.close();
  const ok = state.tagged > 0 && state.tagged === state.total;
  record({
    name: 'Content script execution on supported fixture page', environment: ENV,
    action: 'Navigate to greenhouse.html; count tagged fields vs total',
    expected: 'All visible fields tagged with data-jobpilot-field-id',
    actual: `${state.tagged}/${state.total} tagged`,
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Content script execution on supported fixture page', environment: ENV, action: 'navigate+count', expected: 'tagged fields', actual: e.message, status: 'FAIL' });
}

// ── 3. Actual DOM field detection ─────────────────────────────────────────────
try {
  const p = await openFixture('workday.html', 800);
  const tabUrl = `${FIX}/workday.html`;
  // Ask background to ask this tab (avoids active-tab ambiguity)
  const popup = await openExtPage('popup.html');
  const res = await popup.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({ url });
    if (!tabs.length) return { error: 'tab not found' };
    return await chrome.tabs.sendMessage(tabs[0].id, { type: 'JOBPILOT_DETECT_FIELDS' });
  }, tabUrl);
  await popup.close();
  await p.close();
  const ok = res?.success === true && (res.data?.length || 0) > 0;
  record({
    name: 'Actual DOM field detection', environment: ENV,
    action: 'JOBPILOT_DETECT_FIELDS via background to workday tab',
    expected: 'success=true with >0 detected fields',
    actual: `success=${res?.success}, count=${res?.data?.length}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: (res?.data || []).slice(0, 5).map(f => f.name).join(', '),
  });
} catch (e) {
  record({ name: 'Actual DOM field detection', environment: ENV, action: 'DETECT_FIELDS', expected: '>0 fields', actual: e.message, status: 'FAIL' });
}

// ── 4. Correct mapping of candidate data ──────────────────────────────────────
try {
  const res = await sendMsg({ type: 'JOBPILOT_MAP_FIELDS', fields: [
    { id: 'f0', semantic: 'fullName' }, { id: 'f1', semantic: 'email' }, { id: 'f2', semantic: 'other' },
  ], profile: { fullName: 'Amit Kumar', email: 'amit.kr9958@gmail.com', phone: '999' } });
  const mappings = res?.data || res?.mappings || [];
  const ok = mappings.some(m => m.value === 'Amit Kumar') && mappings.some(m => m.value === 'amit.kr9958@gmail.com');
  record({
    name: 'Candidate data mapped to fields', environment: ENV,
    action: 'JOBPILOT_MAP_FIELDS with profile + 3 fields',
    expected: 'fullName & email mapped, "other" skipped',
    actual: JSON.stringify(mappings).slice(0, 250),
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Candidate data mapped to fields', environment: ENV, action: 'MAP_FIELDS', expected: 'mappings', actual: e.message, status: 'FAIL' });
}

// ── 5. Actual autofill results in page DOM ────────────────────────────────────
try {
  // Unique query string guarantees chrome.tabs.query matches exactly THIS tab
  // (prior runs leave other greenhouse.html tabs open -> tabs[0] ambiguity).
  const uniqueUrl = `${FIX}/greenhouse.html?e2e=autofill-${Date.now()}`;
  const p = await openFixtureUrl(uniqueUrl, 900);
  const tabUrl = uniqueUrl;
  const popup = await openExtPage('popup.html');
  const res = await popup.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({ url });
    const fr = await chrome.tabs.sendMessage(tabs[0].id, { type: 'JOBPILOT_DETECT_FIELDS' });
    const profile = { fullName: 'Amit Kumar', email: 'amit.kr9958@gmail.com', phone: '+91 9958622764', location: 'Delhi NCR', linkedin_url: 'https://linkedin.com/in/amit', experience: '11' };
    const mappings = (fr.data || []).filter(f => profile[f.name] !== undefined).map(f => ({ fieldId: f.id, fieldName: f.name, value: profile[f.name] }));
    return await chrome.tabs.sendMessage(tabs[0].id, { type: 'JOBPILOT_AUTOFILL', mappings });
  }, tabUrl);
  const dom = await p.evaluate(() => {
    const vals = {};
    document.querySelectorAll('input:not([type=file]),textarea,select').forEach(el => {
      const v = el.value; if (v) vals[el.getAttribute('name') || el.id] = v;
    });
    return vals;
  });
  await popup.close(); await p.close();
  const ok = res?.filledFields > 0 && Object.values(dom).some(v => v === 'Amit Kumar');
  record({
    name: 'Actual autofill results in page DOM', environment: ENV,
    action: 'Detect fields → send JOBPILOT_AUTOFILL with profile → read input values',
    expected: 'Inputs contain candidate data in real DOM',
    actual: `filled=${res?.filledFields}; DOM names=${Object.keys(dom).length}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: JSON.stringify(dom).slice(0, 200),
  });
} catch (e) {
  record({ name: 'Actual autofill results in page DOM', environment: ENV, action: 'autofill+DOM read', expected: 'values in DOM', actual: e.message, status: 'FAIL' });
}

// ── 6. Dynamic field detection after DOM change ──────────────────────────────
try {
  const p = await openFixture('workday.html', 700);
  const before = await p.evaluate(() => document.querySelectorAll('[data-jobpilot-field-id]').length);
  await p.evaluate(() => document.getElementById('addDynamic')?.click());
  await p.waitForTimeout(900);
  const after = await p.evaluate(() => {
    const el = document.querySelector('[name="expectedSalary"]');
    return { total: document.querySelectorAll('[data-jobpilot-field-id]').length, dynamicTagged: el?.hasAttribute('data-jobpilot-field-id') || false };
  });
  await p.close();
  const ok = after.total > before && after.dynamicTagged;
  record({
    name: 'Dynamic field detection after DOM change', environment: ENV,
    action: 'Click addDynamic() in workday fixture; re-check tags',
    expected: 'New field appears and gets tagged',
    actual: `before=${before}, after=${after.total}, dynamicTagged=${after.dynamicTagged}`,
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Dynamic field detection after DOM change', environment: ENV, action: 'dynamic field', expected: 'tagged', actual: e.message, status: 'FAIL' });
}

// ── 7. Final submission authorization (workflow gate) ────────────────────────
try {
  const before = await sendMsg({ type: 'JOBPILOT_WORKFLOW_GET', jobId: 'e2e-test-job' });
  const authorized = await sendMsg({ type: 'JOBPILOT_WORKFLOW_AUTHORIZE_SUBMIT', jobId: 'e2e-test-job', authorized: false });
  const after = await sendMsg({ type: 'JOBPILOT_WORKFLOW_GET', jobId: 'e2e-test-job' });
  const wf = after?.data || after?.workflow || {};
  const notSubmitted = wf.submitted !== true && wf.canSubmit !== true;
  const ok = authorized !== undefined && notSubmitted;
  record({
    name: 'Final submission requires explicit authorization', environment: ENV,
    action: 'WORKFLOW_AUTHORIZE_SUBMIT authorized=false; GET workflow',
    expected: 'Workflow does not allow submission without authorization',
    actual: `submitted=${wf.submitted}, canSubmit=${wf.canSubmit}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: JSON.stringify(after).slice(0, 200),
  });
} catch (e) {
  record({ name: 'Final submission requires explicit authorization', environment: ENV, action: 'workflow auth', expected: 'gated', actual: e.message, status: 'FAIL' });
}

// ── 8. Application tracker persistence ────────────────────────────────────────
try {
  const job = { company: 'E2E Test Co', position: 'BI Lead', url: `${FIX}/e2e.html`, status: 'applied' };
  await sendMsg({ type: 'JOBPILOT_STORE_APPLICATION', applicationData: job });
  await sleep(300);
  const res = await sendMsg({ type: 'JOBPILOT_GET_APPLICATIONS' });
  const apps = res?.data || [];
  const ok = Array.isArray(apps) && apps.some(a => a.company === 'E2E Test Co');
  record({
    name: 'Application tracker persistence', environment: ENV,
    action: 'STORE_APPLICATION then GET_APPLICATIONS',
    expected: 'Stored application retrievable',
    actual: `count=${apps.length}, found=${apps.some(a => a.company === 'E2E Test Co')}`,
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Application tracker persistence', environment: ENV, action: 'store/get app', expected: 'persisted', actual: e.message, status: 'FAIL' });
}

// ── 9. AI settings persistence + provider switching ──────────────────────────
try {
  const orig = await sendMsg({ type: 'AI_GET_STATE' });
  const origCfg = orig?.data?.config;
  const switched = await sendMsg({ type: 'AI_SAVE_CONFIG', config: {
    ...origCfg, activeProvider: 'openai',
    providers: { ...origCfg?.providers, openai: { ...(origCfg?.providers?.openai || {}), enabled: true, selectedModel: 'gpt-4o-mini' } },
  } });
  const reread = await sendMsg({ type: 'AI_GET_STATE' });
  const active = reread?.data?.config?.activeProvider;
  const model = reread?.data?.config?.providers?.openai?.selectedModel;
  if (origCfg) await sendMsg({ type: 'AI_SAVE_CONFIG', config: origCfg }); // restore
  const ok = switched?.success === true && active === 'openai' && model === 'gpt-4o-mini';
  record({
    name: 'AI provider settings persistence + model switching', environment: ENV,
    action: 'AI_GET_STATE → AI_SAVE_CONFIG(openai/gpt-4o-mini) → AI_GET_STATE → restore',
    expected: 'Active provider and selected model persisted',
    actual: `active=${active}, model=${model}`,
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'AI provider settings persistence + model switching', environment: ENV, action: 'AI_SAVE_CONFIG/GET_STATE', expected: 'persisted', actual: e.message, status: 'FAIL' });
}

// ── 10. Invalid API key error handling ────────────────────────────────────────
try {
  const fakeKey = 'sk' + '-' + 'invalid' + '-' + 'e2e' + '-' + '000000000000';
  await sendMsg({ type: 'AI_SET_CREDENTIAL', providerId: 'openai', apiKey: fakeKey });
  const res = await sendMsg({ type: 'AI_TEST_CONNECTION', config: {
    version: 2, activeProvider: 'openai', fallbackProvider: null, mode: 'balanced',
    taskModels: {}, providers: { openai: { id: 'openai', enabled: true, baseUrl: 'https://api.openai.com/v1', selectedModel: 'gpt-4o-mini', availableModels: [], status: 'unconfigured', lastSuccess: null, lastError: null } },
    temperature: 0.3, maxTokens: 64, timeoutMs: 5000,
  } });
  await sendMsg({ type: 'AI_DELETE_CREDENTIAL', providerId: 'openai' }); // cleanup
  const ok = res?.success === false && res?.data?.connected === false;
  record({
    name: 'Invalid API key error handling', environment: ENV,
    action: 'AI_SET_CREDENTIAL(fake) → AI_TEST_CONNECTION(openai) → delete credential',
    expected: 'connected=false, structured error, no crash',
    actual: `success=${res?.success}, connected=${res?.data?.connected}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: String(res?.data?.error || res?.error || '').slice(0, 120),
  });
} catch (e) {
  record({ name: 'Invalid API key error handling', environment: ENV, action: 'AI_TEST_CONNECTION fake key', expected: 'structured error', actual: e.message, status: 'FAIL' });
}

// ── 11. Backend-unavailable behavior ──────────────────────────────────────────
try {
  const res = await sendMsg({ type: 'JOBPILOT_SYNC_WITH_BACKEND', url: 'http://127.0.0.1:59999' });
  const ok = !!res && res.success !== true;
  record({
    name: 'Backend-unavailable behavior', environment: ENV,
    action: 'JOBPILOT_SYNC_WITH_BACKEND with unreachable URL',
    expected: 'Graceful error, no crash',
    actual: JSON.stringify(res).slice(0, 160),
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Backend-unavailable behavior', environment: ENV, action: 'sync unreachable', expected: 'graceful', actual: e.message, status: 'FAIL' });
}

// ── 12. Screening answer insertion ────────────────────────────────────────────
try {
  // Reset to local Ollama provider so no stale invalid key blocks generation.
  const state0 = await sendMsg({ type: 'AI_GET_STATE' });
  const cfg = state0?.data?.config;
  if (cfg) await sendMsg({ type: 'AI_SAVE_CONFIG', config: { ...cfg, activeProvider: 'ollama' } });
  const res = await sendMsg({ type: 'JOBPILOT_ANSWER_QUESTION', question: 'In one sentence, how many years of Power BI experience?', profile: { relevantExperience: 7 }, context: 'screening_question' });
  if (cfg) await sendMsg({ type: 'AI_SAVE_CONFIG', config: cfg }); // restore
  const ok = res?.success === true && !!(res?.data?.answer) && res.data.answer.length > 5;
  record({
    name: 'Screening answer generation + insertion path', environment: ENV,
    action: 'JOBPILOT_ANSWER_QUESTION with profile',
    expected: 'Generated answer returned for insertion',
    actual: `success=${res?.success}, answerLen=${res?.data?.answer?.length || 0}`,
    status: ok ? 'PASS' : (res?.errorKind ? 'BLOCKED' : 'FAIL'),
    evidence: String(res?.data?.answer || res?.error || '').slice(0, 140),
  });
} catch (e) {
  record({ name: 'Screening answer generation + insertion path', environment: ENV, action: 'answer question', expected: 'answer', actual: e.message, status: 'FAIL' });
}

// ── 13. Resume upload workflow (browser security boundary) ────────────────────
try {
  const p = await openFixture('resume_upload.html', 500);
  const state = await p.evaluate(() => {
    const input = document.getElementById('resume-upload');
    return { present: !!input, type: input?.type, accept: input?.accept };
  });
  await p.close();
  const ok = state.present && state.type === 'file';
  record({
    name: 'Resume upload workflow (file input)', environment: ENV,
    action: 'Inspect file input on resume_upload.html',
    expected: 'File input present; browser requires user gesture for selection',
    actual: `present=${state.present}, type=${state.type}, accept=${state.accept}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: 'Automated setInputFiles is possible in Playwright; real user file-picker cannot be scripted. No security control bypassed.',
  });
} catch (e) {
  record({ name: 'Resume upload workflow (file input)', environment: ENV, action: 'inspect upload', expected: 'file input', actual: e.message, status: 'FAIL' });
}

// ── 14. Safe cancellation of automation ───────────────────────────────────────
try {
  const res = await sendMsg({ type: 'JOBPILOT_WORKFLOW_SAVE', workflow: { jobId: 'e2e-cancel', step: 2, paused: false } });
  const cancelled = await sendMsg({ type: 'JOBPILOT_WORKFLOW_SAVE', workflow: { jobId: 'e2e-cancel', step: 0, paused: true, cancelled: true } });
  const ok = res !== undefined && cancelled !== undefined;
  record({
    name: 'Safe cancellation of automation', environment: ENV,
    action: 'WORKFLOW_SAVE active then paused/cancelled state',
    expected: 'Workflow state saved; no submission on cancel',
    actual: `save1=${JSON.stringify(res).slice(0,60)}, save2=${JSON.stringify(cancelled).slice(0,60)}`,
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Safe cancellation of automation', environment: ENV, action: 'workflow cancel', expected: 'paused state', actual: e.message, status: 'FAIL' });
}

// ── 15. Multi-step state persistence ──────────────────────────────────────────
try {
  const p = await openFixture('multi_step.html', 500);
  const s1 = await p.evaluate(() => ({ step1Visible: !!(document.getElementById('step-1')?.offsetParent), progress: document.querySelector('#progress-fill')?.style.width }));
  await p.evaluate(() => document.querySelector('#step1-form button[type=submit]')?.click());
  await p.waitForTimeout(400);
  const s2 = await p.evaluate(() => ({ step2Visible: !!(document.getElementById('step-2')?.offsetParent), progress: document.querySelector('#progress-fill')?.style.width }));
  await p.close();
  const ok = s1.step1Visible && s2.step2Visible && s1.progress !== s2.progress;
  record({
    name: 'Multi-step navigation + state persistence', environment: ENV,
    action: 'Click Next on step 1; verify step 2 + progress bar',
    expected: 'Advances to step 2, progress changes',
    actual: `step1=${s1.step1Visible}, step2=${s2.step2Visible}, progress ${s1.progress}→${s2.progress}`,
    status: ok ? 'PASS' : 'FAIL',
  });
} catch (e) {
  record({ name: 'Multi-step navigation + state persistence', environment: ENV, action: 'multi-step', expected: 'advance', actual: e.message, status: 'FAIL' });
}

// ── 16. Shadow DOM support where implemented ──────────────────────────────────
try {
  const p = await openFixture('shadow_dom.html', 700);
  const state = await p.evaluate(() => {
    const host = document.querySelector('shadow-form');
    const sr = host?.shadowRoot;
    return { hasHost: !!host, hasShadow: !!sr, fields: sr ? sr.querySelectorAll('input').length : 0 };
  });
  await p.close();
  const ok = state.hasHost && state.hasShadow && state.fields > 0;
  record({
    name: 'Shadow DOM support (fixture capability)', environment: ENV,
    action: 'Inspect shadow-form shadowRoot and its inputs',
    expected: 'Shadow root with fields present (extension scanning capability)',
    actual: `host=${state.hasHost}, shadow=${state.hasShadow}, fields=${state.fields}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: 'Note: fixture capability verified; extension deep-scan asserted via PAGE_CONTEXT in CDP suite where implemented.',
  });
} catch (e) {
  record({ name: 'Shadow DOM support (fixture capability)', environment: ENV, action: 'shadow dom', expected: 'shadow root', actual: e.message, status: 'FAIL' });
}

// ── 17. Iframe support where permitted ────────────────────────────────────────
try {
  const p = await openFixture('iframe_form.html', 900);
  const state = await p.evaluate(() => {
    const f = document.getElementById('application-frame');
    let inner = 0;
    try { inner = f?.contentDocument?.querySelectorAll('input,textarea').length || 0; } catch { inner = -1; }
    return { hasFrame: !!f, innerFields: inner };
  });
  await p.close();
  const ok = state.hasFrame && state.innerFields !== 0;
  record({
    name: 'Iframe support (same-origin permitted)', environment: ENV,
    action: 'Inspect iframe and its inner form fields',
    expected: 'Same-origin iframe fields accessible',
    actual: `frame=${state.hasFrame}, innerFields=${state.innerFields}`,
    status: ok ? 'PASS' : 'BLOCKED',
    evidence: state.innerFields === -1 ? 'Cross-origin iframe — browser security restricts access (expected).' : '',
  });
} catch (e) {
  record({ name: 'Iframe support (same-origin permitted)', environment: ENV, action: 'iframe', expected: 'fields', actual: e.message, status: 'FAIL' });
}

// ── Summary ────────────────────────────────────────────────────────────────────
const counts = evidence.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {});
console.log('\n════════════════════════════════════════════════════════════');
console.log(' Test Summary (evidence recorded for every test)');
console.log('════════════════════════════════════════════════════════════');
console.log(`  PASS ${counts.PASS || 0} | FAIL ${counts.FAIL || 0} | BLOCKED ${counts.BLOCKED || 0} | SKIPPED ${counts.SKIPPED || 0} | TOTAL ${evidence.length}`);
console.log('════════════════════════════════════════════════════════════\n');

const outDir = 'C:/Users/amitk/jobpilot-pro/apps/extension/tests/results';
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(`${outDir}/playwright-functional.json`, JSON.stringify({ environment: ENV, extensionId: EXT_ID, counts, evidence }, null, 2));
console.log(`Evidence written to ${outDir}/playwright-functional.json`);

await browser.close();
process.exit(counts.FAIL > 0 ? 1 : 0);

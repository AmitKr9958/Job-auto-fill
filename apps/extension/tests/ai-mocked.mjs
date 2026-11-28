/**
 * End-to-end test of the extension's AI answer path. The real Ollama service
 * rejects browser origins with HTTP 403, so CDP Fetch interception supplies a
 * deterministic OpenAI-compatible response. The extension code path is real.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { CDP } from "./cdp-client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, passed: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const c = await CDP.connect(9224);
let capturedRequest = null;
let interceptStatus = 200;

const enableFetch = async (sessionId) => {
  try {
    await c.send("Fetch.enable", { patterns: [{ urlPattern: "*11434/v1/chat/completions*" }] }, sessionId);
  } catch { /* unsupported target */ }
};
// Auto-attach to every target (including the extension service worker that
// actually performs the AI fetch) and enable interception on each session.
await c.send("Target.setAutoAttach", { autoAttach: true, flatten: true, waitForDebuggerOnStart: false });
c.on((m) => {
  if (m.method === "Target.attachedToTarget" && m.params.sessionId) enableFetch(m.params.sessionId);
});
// Also cover targets that existed before auto-attach was enabled.
for (const target of await c.targets()) {
  if (target.type === "page" || target.type === "service_worker" || target.type === "background_page") {
    enableFetch(await c.attach(target.targetId));
  }
}

c.on(async (m) => {
  if (m.method !== "Fetch.requestPaused") return;
  const p = m.params;
  const url = p.url || p.request?.url || "";
  if (!url.includes("127.0.0.1:11434/v1/chat/completions")) return;
  capturedRequest = { url, body: p.request?.postData || "", headers: p.request?.headers || {} };
  const body = interceptStatus === 200
    ? JSON.stringify({
        choices: [{ message: { role: "assistant", content: "7 years of Power BI experience." } }],
        usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
      })
    : JSON.stringify({ error: "mock failure" });
  await c.send(
    "Fetch.fulfillRequest",
    {
      requestId: p.requestId,
      responseCode: interceptStatus,
      responseHeaders: [{ name: "Content-Type", value: "application/json" }],
      body: Buffer.from(body).toString("base64"),
    },
    m.sessionId
  );
});

try {
  const logText = fs.readFileSync("C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log", "utf8");
  const id = logText.match(/chrome-extension:\/\/([a-p]{32})\/background\.js/)?.[1];
  if (!id) throw new Error("extension id not found");

  const t = await c.newPage(`chrome-extension://${id}/popup.html`);
  await sleep(1000);
  const s = await c.attach(t);
  await enableFetch(s);
  await c.send("Fetch.enable", { patterns: [{ urlPattern: "*11434/v1/chat/completions*" }] }, s);

  const ai = await c.evaluate(s, `(async () => {
    return await chrome.runtime.sendMessage({
      type: 'JOBPILOT_ANSWER_QUESTION',
      question: 'How many years of Power BI experience?',
      jobId: null,
      profile: { relevantExperience: 7 },
      context: 'screening_question'
    });
  })()`);

  check("AI answer path returns generated content", ai?.success === true && ai?.data?.answer === "7 years of Power BI experience.", JSON.stringify(ai));
  check("AI request sent with correct model and prompt", !!capturedRequest && capturedRequest.body.includes("gemma4:12b") && capturedRequest.body.includes("screening"), (capturedRequest?.body || "").slice(0, 160));

  interceptStatus = 500;
  const bad = await c.evaluate(s, `(async () => {
    return await chrome.runtime.sendMessage({
      type: 'JOBPILOT_ANSWER_QUESTION', question: 'test', context: 'screening_question'
    });
  })()`);
  check("AI API error handled structurally", bad?.success === false && (bad?.errorKind ? /provider|api|key|error/i.test(bad.errorKind) : /AI API error|provider|unavailable/i.test(bad?.error || "")), JSON.stringify(bad));
} catch (e) {
  check("AI harness completed", false, e.message);
} finally {
  const out = path.join(__dirname, "results");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "ai-mocked.json"), JSON.stringify(results, null, 2));
  console.log(`\n${results.filter(r => r.passed).length}/${results.length} checks passed`);
  c.close();
}

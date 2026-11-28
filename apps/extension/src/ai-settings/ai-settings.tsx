/**
 * Dedicated AI Settings page: provider configuration, dynamic model discovery,
 * task-specific routing, fallback, and honest usage reporting.
 */
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

const TASKS = [
  ["job_analysis", "Job description analysis"], ["job_matching", "Job matching"],
  ["field_classification", "Form field classification"], ["ambiguous_field", "Ambiguous field detection"],
  ["resume_parsing", "Resume parsing"], ["resume_optimization", "Resume optimization"],
  ["cover_letter", "Cover letter generation"], ["screening_answer", "Screening answers"],
  ["interview_prep", "Interview preparation"], ["career_assistant", "Career assistant"],
];

const css = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Inter, system-ui, sans-serif; background:#f8fafc; color:#0f172a; padding:24px; }
.wrap { max-width: 940px; margin: 0 auto; }
h1 { font-size:22px; margin-bottom:4px; }
.sub { color:#64748b; font-size:13px; margin-bottom:18px; }
.card { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:18px; margin-bottom:16px; }
.card h2 { font-size:15px; margin-bottom:12px; }
.row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:10px; }
label { font-size:12px; color:#475569; display:block; margin-bottom:4px; }
input, select { border:1px solid #cbd5e1; border-radius:6px; padding:7px 9px; font-size:13px; min-width:180px; }
input[type=search] { width:100%; }
button { border:none; border-radius:6px; padding:8px 12px; font-size:12px; font-weight:600; cursor:pointer; background:#e2e8f0; color:#0f172a; }
button.primary { background:#4f46e5; color:#fff; }
button.danger { background:#fee2e2; color:#991b1b; }
button:disabled { opacity:.5; cursor:not-allowed; }
.grid { display:grid; grid-template-columns: 1fr 1fr; gap:12px; }
.pill { display:inline-block; border-radius:99px; padding:3px 9px; font-size:11px; font-weight:600; }
.ok { background:#dcfce7; color:#166534; } .bad { background:#fee2e2; color:#991b1b; } .warn { background:#fef3c7; color:#92400e; }
.msg { font-size:12px; margin-top:8px; color:#475569; }
.disclosure { background:#fffbeb; border:1px solid #fde68a; border-radius:8px; padding:12px; font-size:12px; color:#78350f; }
table { width:100%; border-collapse:collapse; font-size:12px; } th,td { text-align:left; padding:6px 8px; border-bottom:1px solid #e2e8f0; }
.options { max-height:180px; overflow:auto; border:1px solid #e2e8f0; border-radius:6px; margin-top:6px; }
.options div { padding:6px 8px; cursor:pointer; font-size:12px; } .options div:hover { background:#eef2ff; }
`;

function send(message: any): Promise<any> {
  return new Promise((resolve) => chrome.runtime.sendMessage(message, (r) => resolve(r)));
}

export default function AISettings() {
  const [state, setState] = useState<any>(null);
  const [providerId, setProviderId] = useState("ollama");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [manualModel, setManualModel] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await send({ type: "AI_GET_STATE" });
    if (r?.success) {
      setState(r.data);
      const p = r.data.config.providers[providerId];
      setBaseUrl(p?.baseUrl || "");
      setModel(p?.selectedModel || "");
    } else setStatus(r?.error || "Unable to load AI settings");
  };
  useEffect(() => { load(); }, [providerId]);

  const descriptor = useMemo(() => state?.providers?.find((p: any) => p.id === providerId), [state, providerId]);
  const providerConfig = state?.config?.providers?.[providerId];
  const models = (providerConfig?.availableModels || []).filter((m: string) => m.toLowerCase().includes(modelFilter.toLowerCase()));

  const mutateConfig = async (patch: (c: any) => void) => {
    if (!state) return;
    const next = JSON.parse(JSON.stringify(state.config));
    patch(next);
    const r = await send({ type: "AI_SAVE_CONFIG", config: next });
    if (r?.success) setState({ ...state, config: next });
    else setStatus(r?.error || "Save failed");
  };

  const saveKey = async () => {
    setBusy(true);
    const r = await send({ type: "AI_SET_CREDENTIAL", providerId, apiKey });
    setBusy(false);
    setStatus(r?.success ? `Key saved (${r.data.masked}). Plaintext is never displayed again.` : r?.error);
    setApiKey("");
    await load();
  };

  const fetchModels = async () => {
    setBusy(true);
    const config = JSON.parse(JSON.stringify(state.config));
    config.providers[providerId].baseUrl = baseUrl;
    const r = await send({ type: "AI_DISCOVER_MODELS", providerId, config });
    setBusy(false);
    if (r?.success) {
      setStatus(r.data.message);
      setState({ ...state, config });
    } else setStatus(r?.error || r?.data?.message || "Model discovery failed");
  };

  const test = async () => {
    setBusy(true);
    const config = JSON.parse(JSON.stringify(state.config));
    config.providers[providerId].baseUrl = baseUrl;
    config.providers[providerId].selectedModel = manualModel || model;
    config.activeProvider = providerId;
    const r = await send({ type: "AI_TEST_CONNECTION", config });
    setBusy(false);
    setStatus(r?.data?.message || r?.error || "Test completed");
  };

  const summary = state?.usage || {};
  return <><style>{css}</style><div className="wrap">
    <h1>AI Model Manager</h1>
    <div className="sub">Configure providers, discover models, route tasks, and inspect real usage.</div>

    <div className="disclosure">
      <strong>Credential disclosure.</strong> API keys are encrypted locally with a non-extractable WebCrypto key
      stored in IndexedDB; only ciphertext is written to extension storage. This is not a server-side vault — code
      running in this extension can request decryption. Never send keys to websites being autofilled. For production,
      point the <em>Custom</em> provider at an authenticated backend AI gateway.
    </div>

    <div className="card" style={{ marginTop: 16 }}>
      <h2>Providers</h2>
      <div className="row">
        {state?.providers?.map((p: any) => {
          const meta = state.credentials.find((c: any) => c.providerId === p.id);
          return <button key={p.id} className={providerId === p.id ? "primary" : ""} onClick={() => setProviderId(p.id)}>
            {p.label} {meta?.configured ? <span className="pill ok">key</span> : p.requiresKey ? <span className="pill warn">needs key</span> : null}
          </button>;
        })}
      </div>
      {descriptor && <div className="msg">{descriptor.help}</div>}
    </div>

    <div className="card">
      <h2>Configuration — {descriptor?.label || providerId}</h2>
      <div className="grid">
        <div>
          <label>API key {descriptor?.requiresKey ? "(required)" : "(optional)"}</label>
          <input type="password" placeholder={state?.credentials?.find((c: any) => c.providerId === providerId)?.masked || "Enter key"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" disabled={busy} onClick={saveKey}>Save key</button>
            <button className="danger" disabled={busy} onClick={async () => { await send({ type: "AI_DELETE_CREDENTIAL", providerId }); setStatus("Key removed"); await load(); }}>Remove</button>
          </div>
        </div>
        <div>
          <label>Base URL</label>
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          <div className="msg">Provider default: {descriptor?.baseUrl || "custom"}</div>
        </div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={busy} onClick={() => mutateConfig((c) => { c.providers[providerId].enabled = !c.providers[providerId].enabled; })}>
          {providerConfig?.enabled ? "Disable provider" : "Enable provider"}
        </button>
        <button disabled={busy} onClick={() => mutateConfig((c) => { c.activeProvider = providerId; })}>Set default</button>
        <button disabled={busy} onClick={() => mutateConfig((c) => { c.fallbackProvider = providerId; })}>Set fallback</button>
        <button disabled={busy} onClick={fetchModels}>Fetch models</button>
        <button disabled={busy} onClick={test}>Test connection</button>
      </div>
      <div style={{ marginTop: 12 }}>
        <label>Selected model</label>
        <input value={manualModel || model} placeholder="Enter or select a model ID" onChange={(e) => setManualModel(e.target.value)} />
        <button className="primary" style={{ marginTop: 8 }} onClick={() => mutateConfig((c) => { c.providers[providerId].selectedModel = manualModel || model; })}>Save model</button>
        <input type="search" placeholder="Filter discovered models" value={modelFilter} onChange={(e) => setModelFilter(e.target.value)} style={{ marginTop: 10 }} />
        <div className="options">
          {models.length === 0 && <div>No models loaded — use Fetch models or enter an ID manually.</div>}
          {models.map((m: string) => <div key={m} onClick={() => { setModel(m); setManualModel(m); }}>
            {m}
          </div>)}
        </div>
        <div className="msg">Status: <span className={`pill ${providerConfig?.status === "connected" ? "ok" : providerConfig?.status === "unconfigured" ? "warn" : "bad"}`}>{providerConfig?.status || "unconfigured"}</span>
          {providerConfig?.lastSuccess ? ` · last success ${providerConfig.lastSuccess}` : ""}
          {providerConfig?.lastError ? ` · last error ${providerConfig.lastError}` : ""}
        </div>
      </div>
    </div>

    <div className="card">
      <h2>Routing</h2>
      <div className="row">
        {(["fast", "balanced", "quality", "manual"] as const).map((m) => (
          <button key={m} className={state?.config?.mode === m ? "primary" : ""} onClick={() => mutateConfig((c) => { c.mode = m; })}>{m}</button>
        ))}
      </div>
      <table style={{ marginTop: 12 }}>
        <thead><tr><th>Task</th><th>Model</th></tr></thead>
        <tbody>{TASKS.map(([id, label]) => {
          const current = state?.config?.taskModels?.[id];
          return <tr key={id}><td>{label}</td><td>
            <select value={current && current !== "auto" ? `${current.provider}|${current.model}` : "auto"}
              onChange={(e) => mutateConfig((c) => {
                const v = e.target.value;
                c.taskModels[id] = v === "auto" ? "auto" : { provider: v.split("|")[0], model: v.split("|").slice(1).join("|") };
              })}>
              <option value="auto">Auto (router)</option>
              {Object.entries(state?.config?.providers || {}).filter(([, pc]: any) => pc.enabled && pc.selectedModel).map(([pid, pc]: any) => (
                <option key={`${pid}|${pc.selectedModel}`} value={`${pid}|${pc.selectedModel}`}>{pid} / {pc.selectedModel}</option>
              ))}
            </select>
          </td></tr>;
        })}</tbody>
      </table>
    </div>

    <div className="card">
      <h2>AI usage (reported by providers only)</h2>
      <div className="row">
        <span className="pill">Today: {summary.requestsToday ?? 0}</span>
        <span className="pill">Total: {summary.totalRequests ?? 0}</span>
        <span className="pill">Failed: {summary.failedRequests ?? 0}</span>
        <span className="pill">Tokens: {summary.totalTokens ?? 0}</span>
        <span className="pill">Avg latency: {summary.averageLatencyMs ?? 0} ms</span>
        <span className="pill warn">Cost: not reported</span>
      </div>
      <div className="msg">By provider: {Object.entries(summary.byProvider || {}).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"}</div>
    </div>

    {status && <div className="card"><div className="msg">{status}</div></div>}
  </div></>;
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<AISettings />);

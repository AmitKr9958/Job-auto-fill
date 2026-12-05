/**
 * Dedicated AI Settings page: provider configuration, dynamic model discovery,
 * task-specific routing, fallback, and honest usage reporting.
 */
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

const TASKS = [
  ["job_matching", "Job matching"], ["job_analysis", "Job description analysis"],
  ["resume_optimization", "Resume optimization"], ["resume_generation", "Resume generation"],
  ["cover_letter", "Cover letter generation"], ["screening_answer", "Screening answers"],
  ["interview_prep", "Interview preparation"], ["career_assistant", "Career assistant"],
  ["skill_gap_analysis", "Skill-gap analysis"],
  ["field_classification", "Form field classification"], ["ambiguous_field", "Ambiguous field detection"],
  ["resume_parsing", "Resume parsing"],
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
.section { margin-top:18px; border-top:1px solid #e2e8f0; padding-top:14px; }
.small { font-size:11px; color:#64748b; }
textarea { width:100%; border:1px solid #cbd5e1; border-radius:6px; padding:8px; font-size:12px; font-family:ui-monospace,monospace; }
.toast { position:fixed; right:20px; bottom:20px; max-width:420px; background:#0f172a; color:#fff; padding:12px 14px; border-radius:8px; font-size:12px; z-index:99; box-shadow:0 8px 24px rgba(0,0,0,.2); }
.toast.error { background:#991b1b; }
.modal-bg { position:fixed; inset:0; background:rgba(15,23,42,.5); display:grid; place-items:center; z-index:100; }
.modal { background:#fff; border-radius:12px; padding:22px; width:min(560px,92vw); max-height:86vh; overflow:auto; }
.status-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.status-box { background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px; }
.progress { height:5px; background:#e2e8f0; border-radius:99px; overflow:hidden; }
.progress > i { display:block; height:100%; background:#4f46e5; }
`;


function send(message: any): Promise<any> {
  return new Promise((resolve) => chrome.runtime.sendMessage(message, (r) => resolve(r)));
}

const EMPTY_CUSTOM: any = {
  id: "", label: "", baseUrl: "", chatPath: "/chat/completions", modelsPath: "/models",
  auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true,
  defaultModel: "", help: "", timeoutMs: 30000, customHeadersText: "",
};

export default function AISettings() {
  const [state, setState] = useState<any>(null);
  const [providerId, setProviderId] = useState("ollama");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [manualModel, setManualModel] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [testResult, setTestResult] = useState<any>(null);
  const [customList, setCustomList] = useState<any[]>([]);
  const [customForm, setCustomForm] = useState<any>(EMPTY_CUSTOM);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [importText, setImportText] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [backendUrl, setBackendUrl] = useState("http://localhost:8000");
  const [backendToken, setBackendToken] = useState("");
  const [backendTokenConfigured, setBackendTokenConfigured] = useState(false);

  const notify = (text: string, error = false) => {
    setToast({ text, error });
    window.setTimeout(() => setToast(null), 5000);
  };

  const load = async () => {
    // Read exclusively from chrome.storage.local so credentials/config stay local.
    const storedLocal: any = await new Promise((resolve) =>
      chrome.storage.local.get(["backendUrl", "ai_backend_url"], resolve)
    );
    setBackendUrl(
      storedLocal?.ai_backend_url || storedLocal?.backendUrl || "http://localhost:8000"
    );
    const [r, custom] = await Promise.all([send({ type: "AI_GET_STATE" }), send({ type: "AI_CUSTOM_PROVIDERS" })]);
    if (r?.success) {
      setState(r.data);
      setBackendTokenConfigured(!!r.data.credentials?.some((item: any) => item.providerId === "backend_session" && item.configured));
      setCustomList(custom?.data?.customProviders || []);
      const p = r.data.config.providers[providerId];
      setBaseUrl(p?.baseUrl || "");
      setModel(p?.selectedModel || "");
    } else notify(r?.error || "Unable to load AI settings", true);
    const h = await send({ type: "AI_HEALTH" });
    if (h?.success) setHealth(h.data);
  };
  useEffect(() => { load(); }, [providerId]);

  const descriptor = useMemo(() => {
    if (!state) return null;
    return state.providers?.find((p: any) => p.id === providerId)
      || customList.find((p: any) => p.id === providerId) || null;
  }, [state, providerId, customList]);
  const providerConfig = state?.config?.providers?.[providerId];
  const models = (providerConfig?.availableModels || []).filter((m: string) => m.toLowerCase().includes(modelFilter.toLowerCase()));
  const credential = state?.credentials?.find((c: any) => c.providerId === providerId);

  const mutateConfig = async (patch: (c: any) => void, message = "Configuration saved") => {
    if (!state) return;
    const next = JSON.parse(JSON.stringify(state.config));
    patch(next);
    const r = await send({ type: "AI_SAVE_CONFIG", config: next });
    if (r?.success) { setState({ ...state, config: next }); notify(message); }
    else notify(r?.error || "Save failed", true);
  };

  const saveBackendGateway = async () => {
    const normalized = backendUrl.trim().replace(/\/+$/, "");
    let parsed: URL;
    try { parsed = new URL(normalized); } catch { notify("Enter a valid backend URL.", true); return; }
    const localHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    if ((!localHttp && parsed.protocol !== "https:") || parsed.username || parsed.password || parsed.search || parsed.hash) {
      notify("Use HTTPS for remote backends. Plain HTTP is allowed only for localhost. Do not send a session token to an untrusted host.", true); return;
    }
    setBusy(true);
    await new Promise<void>((resolve) =>
      chrome.storage.local.set({ backendUrl: normalized, ai_backend_url: normalized }, resolve)
    );
    let result: any = { success: true };
    if (backendToken.trim()) {
      result = await send({ type: "AI_SET_CREDENTIAL", providerId: "backend_session", apiKey: backendToken.trim() });
    }
    setBusy(false);
    if (!result?.success) { notify(result?.error || "Could not save backend session.", true); return; }
    setBackendToken("");
    setBackendTokenConfigured(backendToken.trim() ? true : backendTokenConfigured);
    notify("Backend gateway settings saved. Ollama requests will use this authenticated gateway.");
  };

  const removeBackendSession = async () => {
    setBusy(true);
    const r = await send({ type: "AI_DELETE_CREDENTIAL", providerId: "backend_session" });
    setBusy(false);
    if (r?.success) { setBackendTokenConfigured(false); setBackendToken(""); notify("Backend session removed."); }
    else notify(r?.error || "Could not remove backend session.", true);
  };

  const saveKey = async () => {
    if (!apiKey.trim()) { notify("Enter an API key first.", true); return; }
    setBusy(true);
    const r = await send({ type: "AI_SET_CREDENTIAL", providerId, apiKey: apiKey.trim() });
    setBusy(false);
    notify(r?.success ? `Key saved (${r.data.masked}). Plaintext is never displayed again.` : (r?.error || "Save failed"), !r?.success);
    setApiKey(""); setShowKey(false);
    await load();
  };

  const fetchModels = async () => {
    setBusy(true);
    const config = JSON.parse(JSON.stringify(state.config));
    config.providers[providerId].baseUrl = baseUrl;
    const r = await send({ type: "AI_DISCOVER_MODELS", providerId, config });
    setBusy(false);
    if (r?.success) { notify(r.data.message); setState({ ...state, config }); }
    else notify(r?.error || r?.data?.message || "Model discovery failed — enter a model ID manually below.", true);
  };

  const test = async () => {
    setBusy(true); setTestResult(null);
    const config = JSON.parse(JSON.stringify(state.config));
    config.providers[providerId].baseUrl = baseUrl;
    config.providers[providerId].selectedModel = manualModel || model;
    config.activeProvider = providerId;
    const r = await send({ type: "AI_TEST_CONNECTION", config });
    setBusy(false);
    setTestResult(r?.data || { message: r?.error || "Test failed", errorKind: "unknown", connected: false });
    notify(r?.data?.connected ? "Connection successful" : (r?.data?.message || r?.error || "Test failed"), !r?.data?.connected);
  };

  const saveCustom = async () => {
    setBusy(true);
    let customHeaders: any = undefined;
    if (customForm.customHeadersText.trim()) {
      try {
        customHeaders = JSON.parse(customForm.customHeadersText);
        if (!customHeaders || typeof customHeaders !== "object" || Array.isArray(customHeaders)) throw new Error();
      } catch { setBusy(false); notify("Custom headers must be a JSON object.", true); return; }
    }
    const payload = { ...customForm, customHeaders, customHeadersText: undefined };
    const r = await send({ type: "AI_CUSTOM_PROVIDER_SAVE", provider: payload });
    setBusy(false);
    if (r?.success) {
      notify(`Provider "${r.data.provider.label}" added. Enter its API key if required.`);
      setProviderId(r.data.provider.id); setShowCustomForm(false); setCustomForm(EMPTY_CUSTOM);
      await load();
    } else notify(r?.error || "Could not save provider", true);
  };

  const removeCustom = async (id: string) => {
    setBusy(true);
    const r = await send({ type: "AI_CUSTOM_PROVIDER_REMOVE", id, confirm: true });
    setBusy(false);
    notify(r?.success ? "Provider removed (its key and routing entries were removed too)." : (r?.error || "Remove failed"), !r?.success);
    setPendingRemove(null);
    if (r?.success) { setProviderId("ollama"); await load(); }
  };

  const exportConfig = async () => {
    const r = await send({ type: "AI_CONFIG_EXPORT" });
    if (!r?.success) { notify(r?.error || "Export failed", true); return; }
    const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `jobpilot-ai-config-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    notify("Configuration exported — API keys are not included.");
  };

  const importConfig = async () => {
    setBusy(true);
    const r = await send({ type: "AI_CONFIG_IMPORT", backup: importText });
    setBusy(false);
    if (r?.success) { notify("Configuration imported. Re-enter API keys where needed."); setShowImport(false); setImportText(""); await load(); }
    else notify(r?.error || "Import failed", true);
  };

  const setTaskFallback = async (task: string, value: string) => {
    const [p, m] = value === "auto" ? ["auto", ""] : value.split("|");
    const r = await send({ type: "AI_TASK_FALLBACK", task, fallback: value === "auto" ? "auto" : { provider: p, model: m } });
    notify(r?.success ? "Task fallback saved" : (r?.error || "Save failed"), !r?.success);
    await load();
  };

  const allProviders: any[] = state?.providers || [];
  const fallbackOptions = ["auto", ...allProviders.filter((p: any) => p.enabled).flatMap((p: any) => {
    const pc = state?.config?.providers?.[p.id];
    return pc?.selectedModel ? [`${p.id}|${pc.selectedModel}`] : [];
  })];

  return <><style>{css}</style><div className="wrap">
    <h1>AI Model Settings</h1>
    <div className="sub">Change providers, models, API keys, task routing and fallbacks without editing code.</div>

    <div className="disclosure">
      <strong>Credential disclosure.</strong> API keys are encrypted locally with a non-extractable WebCrypto AES-GCM key
      stored in IndexedDB; only ciphertext is written to extension storage. This is <em>not</em> a hardware-backed or
      server-side vault — code running in this extension can request decryption. Keys are never sent to websites,
      logged, shown again after saving, or included in exports. For production, point <em>Custom</em> at an
      authenticated backend AI gateway.
    </div>

    {busy && <div className="progress" style={{ marginTop: 12 }}><i style={{ width: "60%" }} /></div>}

    <div className="card" style={{ marginTop: 16 }}>
      <h2>Backend gateway — required for Ollama</h2>
      <div className="small" style={{ marginBottom: 10 }}>
        Ollama requests are sent through your authenticated JobPilot backend. Sign in to your backend first
        (POST /api/v1/auth/login), then paste the returned access_token here. The token is encrypted in the
        extension credential vault and is never stored in Chrome sync storage.
      </div>
      <div className="grid">
        <div><label>Backend URL</label><input style={{ width: "100%" }} value={backendUrl} onChange={(e) => setBackendUrl(e.target.value)} placeholder="http://localhost:8000" /></div>
        <div><label>Backend access token (JWT)</label><input style={{ width: "100%" }} type="password" autoComplete="off" value={backendToken} onChange={(e) => setBackendToken(e.target.value)} placeholder={backendTokenConfigured ? "Saved token — enter only to replace" : "Paste access_token from backend login"} /></div>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="primary" onClick={saveBackendGateway} disabled={busy}>Save backend connection</button>
        <button className="danger" onClick={removeBackendSession} disabled={busy || !backendTokenConfigured}>Remove saved session</button>
        <span className={`pill ${backendTokenConfigured ? "ok" : "warn"}`}>{backendTokenConfigured ? "Session token saved" : "Session token required"}</span>
      </div>
      <div className="small">Access tokens expire according to your backend JWT settings. When expired, sign in again and replace the token.</div>
    </div>

    <div className="card" style={{ marginTop: 16 }}>
      <h2>A. Active AI configuration</h2>
      <div className="status-grid">
        <div className="status-box"><div className="small">Active provider</div><b>{state?.active?.provider || state?.config?.activeProvider || "—"}</b></div>
        <div className="status-box"><div className="small">Active model</div><b className="mono">{state?.active?.model || "—"}</b></div>
        <div className="status-box"><div className="small">Connection</div>
          <span className={`pill ${providerConfig?.status === "connected" ? "ok" : providerConfig?.status === "unconfigured" ? "warn" : "bad"}`}>{providerConfig?.status || "unconfigured"}</span>
        </div>
        <div className="status-box"><div className="small">Last successful test</div><b className="small">{providerConfig?.lastSuccess || "never"}</b></div>
        <div className="status-box"><div className="small">Default provider</div><b>{state?.config?.activeProvider || "—"}</b></div>
        <div className="status-box"><div className="small">Fallback provider</div><b>{state?.config?.fallbackProvider || "none"}</b></div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="primary" onClick={test} disabled={busy || !providerId}>Test connection</button>
        <button onClick={() => mutateConfig((c) => { c.activeProvider = providerId; }, "Default provider updated")}>Set as default</button>
        <button onClick={() => mutateConfig((c) => { c.fallbackProvider = providerId; }, "Fallback provider updated")}>Set as fallback</button>
        <button onClick={() => mutateConfig((c) => { c.providers[providerId].enabled = !c.providers[providerId].enabled; }, "Provider enable state updated")}>{providerConfig?.enabled ? "Disable provider" : "Enable provider"}</button>
        <button onClick={() => mutateConfig((c) => { c.allowPaid = !c.allowPaid; }, "Paid-provider opt-in updated")}>
          {state?.config?.allowPaid ? "Paid providers: OPTED IN" : "Free-only mode (recommended)"}
        </button>
      </div>
      {testResult && <div className="msg" style={{ marginTop: 10 }}>
        <b>{testResult.connected ? "Connection successful" : "Connection failed"}</b> · {testResult.message}
        {testResult.errorKind && <> · <span className="pill bad">{testResult.errorKind}</span></>}
        {testResult.servedBy && <> · served by {testResult.servedBy.provider}/{testResult.servedBy.model}</>}
        {testResult.fallbackUsed && <> · <span className="pill warn">fallback used</span></>}
      </div>}
    </div>

    <div className="card">
      <h2>B. Provider management</h2>
      <div className="row">
        {allProviders.map((p: any) => {
          const meta = state?.credentials?.find((c: any) => c.providerId === p.id);
          const pc = state?.config?.providers?.[p.id];
          return <button key={p.id} className={providerId === p.id ? "primary" : ""} onClick={() => setProviderId(p.id)}>
            {p.label} {meta?.configured ? <span className="pill ok">key</span> : p.requiresKey ? <span className="pill warn">needs key</span> : null}
            {pc?.enabled === false ? <span className="pill bad">off</span> : null}
          </button>;
        })}
        {customList.map((p: any) => <button key={p.id} className={providerId === p.id ? "primary" : ""} onClick={() => setProviderId(p.id)}>
          {p.label} <span className="pill ok">custom</span>
        </button>)}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button onClick={() => setShowCustomForm((v) => !v)}>{showCustomForm ? "Cancel" : "Add custom provider"}</button>
        {customList.some((p: any) => p.id === providerId) && <button className="danger" onClick={() => setPendingRemove(providerId)}>Remove selected custom provider</button>}
      </div>
      <div className="small" style={{ marginTop: 8 }}>Removing a provider requires confirmation and removes only that provider's key and routing entries.</div>

      {showCustomForm && <div className="section">
        <h3>New OpenAI-compatible provider</h3>
        <div className="grid">
          <div><label>Provider ID (unique)</label><input value={customForm.id} onChange={(e) => setCustomForm({ ...customForm, id: e.target.value })} placeholder="my-provider" /></div>
          <div><label>Display name</label><input value={customForm.label} onChange={(e) => setCustomForm({ ...customForm, label: e.target.value })} placeholder="My Provider" /></div>
          <div><label>API base URL</label><input value={customForm.baseUrl} onChange={(e) => setCustomForm({ ...customForm, baseUrl: e.target.value })} placeholder="https://api.example.com/v1" /></div>
          <div><label>Chat path</label><input value={customForm.chatPath} onChange={(e) => setCustomForm({ ...customForm, chatPath: e.target.value })} /></div>
          <div><label>Models path (blank = no discovery)</label><input value={customForm.modelsPath} onChange={(e) => setCustomForm({ ...customForm, modelsPath: e.target.value })} /></div>
          <div><label>Default model ID</label><input value={customForm.defaultModel} onChange={(e) => setCustomForm({ ...customForm, defaultModel: e.target.value })} /></div>
          <div><label>Authentication</label><select value={customForm.auth} onChange={(e) => setCustomForm({ ...customForm, auth: e.target.value })}>
            <option value="bearer">Bearer token</option><option value="x-api-key">x-api-key</option><option value="query-key">Query parameter</option><option value="none">None (local)</option>
          </select></div>
          <div><label>Chat style</label><select value={customForm.chatStyle} onChange={(e) => setCustomForm({ ...customForm, chatStyle: e.target.value })}>
            <option value="openai">OpenAI-compatible</option><option value="anthropic">Anthropic</option><option value="gemini">Gemini</option>
          </select></div>
          <div><label>Timeout (ms)</label><input type="number" value={customForm.timeoutMs} onChange={(e) => setCustomForm({ ...customForm, timeoutMs: Number(e.target.value) })} /></div>
          <div><label>Requires API key</label><select value={String(customForm.requiresKey)} onChange={(e) => setCustomForm({ ...customForm, requiresKey: e.target.value === "true" })}>
            <option value="true">Yes</option><option value="false">No</option>
          </select></div>
        </div>
        <div><label>Custom headers (JSON, secrets are rejected)</label><textarea rows={3} value={customForm.customHeadersText} onChange={(e) => setCustomForm({ ...customForm, customHeadersText: e.target.value })} placeholder='{"X-Custom":"value"}' /></div>
        <button className="primary" style={{ marginTop: 10 }} onClick={saveCustom} disabled={busy}>Add provider</button>
      </div>}
    </div>

    <div className="card">
      <h2>C. API key management — {descriptor?.label || providerId}</h2>
      <label>API key {descriptor?.requiresKey ? "(required)" : "(optional — local providers need none)"}</label>
      <div className="row">
        <input style={{ flex: 1 }} type={showKey ? "text" : "password"} autoComplete="off"
          placeholder={credential?.masked || (descriptor?.requiresKey ? "Enter new API key" : "Not required")}
          value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        <button onClick={() => setShowKey((v) => !v)}>{showKey ? "Hide" : "Show"}</button>
        <button className="primary" onClick={saveKey} disabled={busy || !apiKey.trim()}>Save key</button>
        <button className="danger" onClick={async () => {
          const r = await send({ type: "AI_DELETE_CREDENTIAL", providerId });
          notify(r?.success ? "Key removed" : (r?.error || "Remove failed"), !r?.success); await load();
        }}>Remove key</button>
      </div>
      <div className="small" style={{ marginTop: 8 }}>Saved keys are never displayed in full. Empty or invalid keys are rejected. Ollama and LM Studio work without keys when their servers allow unauthenticated access.</div>
    </div>

    <div className="card">
      <h2>D. Model selection — {descriptor?.label || providerId}</h2>
      <div className="grid">
        <div><label>API base URL</label><input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          <div className="small">Default: {descriptor?.baseUrl || "custom"} · For Ollama use {descriptor?.baseUrl || "http://127.0.0.1:11434/v1"}; LM Studio typically http://127.0.0.1:1234/v1</div>
        </div>
        <div><label>Selected model ID</label><input value={manualModel || model} onChange={(e) => setManualModel(e.target.value)} placeholder="Enter or select a model ID" /></div>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={fetchModels} disabled={busy}>Fetch / refresh models</button>
        <button className="primary" onClick={() => mutateConfig((c) => { c.providers[providerId].baseUrl = baseUrl; c.providers[providerId].selectedModel = manualModel || model; }, "Model saved")}>Save model</button>
        <button onClick={() => { const cfg = JSON.parse(JSON.stringify(state.config)); cfg.providers[providerId].baseUrl = baseUrl; cfg.providers[providerId].selectedModel = manualModel || model; cfg.activeProvider = providerId; send({ type: "AI_TEST_CONNECTION", config: cfg }).then((r) => { setTestResult(r?.data || {}); notify(r?.data?.connected ? "Model test OK" : (r?.data?.message || "Model test failed"), !r?.data?.connected); }); }} disabled={busy}>Test selected model</button>
      </div>
      <input type="search" placeholder="Search models by name" value={modelFilter} onChange={(e) => setModelFilter(e.target.value)} style={{ marginTop: 12 }} />
      <div className="options">
        {models.length === 0 && <div>No models loaded — discovery endpoint may be unavailable. Enter a model ID manually above.</div>}
        {models.map((m: string) => <div key={m} onClick={() => { setModel(m); setManualModel(m); }}>
          {m} {m === (providerConfig?.selectedModel) ? <span className="pill ok">selected</span> : null}
        </div>)}
      </div>
      <div className="msg">Availability: <span className={`pill ${providerConfig?.status === "connected" ? "ok" : "warn"}`}>{providerConfig?.status || "unconfigured"}</span>
        {providerConfig?.lastError ? ` · last error: ${providerConfig.lastError}` : ""} · Context/capabilities are shown only when the provider supplies them.</div>
    </div>

    <div className="card">
      <h2>E. Task-based model routing &amp; per-task fallback</h2>
      <div className="row">{(["fast", "balanced", "quality", "manual"] as const).map((m) => (
        <button key={m} className={state?.config?.mode === m ? "primary" : ""} onClick={() => mutateConfig((c) => { c.mode = m; }, "Routing mode updated")}>{m}</button>
      ))}</div>
      <div className="small" style={{ marginTop: 8 }}>If a task model is "Auto", the router uses the default model. If a task fallback is configured, it is reported in the result when used.</div>
      <table style={{ marginTop: 12 }}>
        <thead><tr><th>Task</th><th>Model</th><th>Fallback</th></tr></thead>
        <tbody>{TASKS.map(([id, label]) => {
          const current = state?.config?.taskModels?.[id];
          const fallback = state?.config?.taskFallbacks?.[id];
          return <tr key={id}><td>{label}</td><td>
            <select value={current && current !== "auto" ? `${current.provider}|${current.model}` : "auto"}
              onChange={(e) => mutateConfig((c) => {
                const v = e.target.value;
                c.taskModels[id] = v === "auto" ? "auto" : { provider: v.split("|")[0], model: v.split("|").slice(1).join("|") };
              })}>
              <option value="auto">Auto (default model)</option>
              {fallbackOptions.filter((v) => v !== "auto").map((v: string) => <option key={v} value={v}>{v}</option>)}
            </select>
          </td><td>
            <select value={fallback ? `${fallback.provider}|${fallback.model}` : "auto"} onChange={(e) => setTaskFallback(id, e.target.value)}>
              <option value="auto">None</option>
              {fallbackOptions.filter((v) => v !== "auto").map((v: string) => <option key={v} value={v}>{v}</option>)}
            </select>
          </td></tr>;
        })}</tbody>
      </table>
    </div>

    <div className="card">
      <h2>F. Configuration backup, local data export &amp; delete</h2>
      <div className="row">
        <button onClick={exportConfig}>Export AI config (no secrets)</button>
        <button onClick={async () => {
          const r = await send({ type: "JOBPILOT_DATA_EXPORT" });
          if (!r?.success) { notify(r?.error || "Data export failed", true); return; }
          const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = `jobpilot-local-data-${new Date().toISOString().slice(0, 10)}.json`; a.click();
          URL.revokeObjectURL(url);
          notify("All local profile/job/application data exported.");
        }}>Export all local data</button>
        <button onClick={() => setShowImport((v) => !v)}>{showImport ? "Cancel import" : "Import AI config"}</button>
        <button className="danger" onClick={async () => {
          if (!window.confirm("Delete all locally stored profile, resumes, jobs, and applications? API keys are cleared separately above.")) return;
          const r = await send({ type: "JOBPILOT_DATA_DELETE" });
          if (r?.success) notify("All local user data deleted from chrome.storage.");
          else notify(r?.error || "Delete failed", true);
        }}>Delete local user data</button>
      </div>
      {showImport && <div style={{ marginTop: 10 }}>
        <label>Paste a previously exported configuration</label>
        <textarea rows={8} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder='{"format":"jobpilot-ai-config",...}' />
        <button className="primary" style={{ marginTop: 8 }} onClick={importConfig} disabled={!importText.trim()}>Validate &amp; import</button>
        <div className="small">Credentials are never imported or exported. Re-enter API keys after a restore.</div>
      </div>}
    </div>

    <div className="card">
      <h2>G. Provider health &amp; usage</h2>
      <table><thead><tr><th>Provider</th><th>Model</th><th>Status</th><th>Requests</th><th>Failed</th><th>Tokens</th><th>Avg ms</th></tr></thead>
        <tbody>{(health?.providers || []).map((p: any) => <tr key={p.id}>
          <td>{p.label}</td><td className="mono">{state?.config?.providers?.[p.id]?.selectedModel || "—"}</td>
          <td><span className={`pill ${p.status === "connected" ? "ok" : "warn"}`}>{p.status}</span></td>
          <td>{p.requests}</td><td>{p.failed}</td><td>{p.tokens}</td><td>{p.avgLatencyMs}</td>
        </tr>)}</tbody>
      </table>
      <div className="row" style={{ marginTop: 10 }}>
        <span className="pill">Today: {state?.usage?.requestsToday ?? 0}</span>
        <span className="pill">Total: {state?.usage?.totalRequests ?? 0}</span>
        <span className="pill">Tokens: {state?.usage?.totalTokens ?? 0}</span>
        <span className="pill warn">Cost: not reported (no reliable pricing data)</span>
      </div>
      <div className="small" style={{ marginTop: 8 }}>Usage is recorded by the existing provider adapters. Token counts and latency come from real requests; no cost is fabricated.</div>
    </div>

    <div className="card">
      <h2>H. Local providers</h2>
      <div className="small">Ollama: default base URL <b>http://127.0.0.1:11434/v1</b>, no API key. If the browser connection is blocked, set <b>OLLAMA_ORIGINS</b> to allow this extension's origin, or use a Custom provider pointed at an authenticated gateway. LM Studio: typical base URL <b>http://127.0.0.1:1234/v1</b>, no API key when the server allows it.</div>
    </div>

    {pendingRemove && <div className="modal-bg"><div className="modal">
      <h2>Remove custom provider?</h2>
      <p className="msg">This removes "{pendingRemove}", its saved API key, and its task routing entries. Built-in providers are not affected. This cannot be undone.</p>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="danger" onClick={() => removeCustom(pendingRemove)} disabled={busy}>Yes, remove</button>
        <button onClick={() => setPendingRemove(null)}>Cancel</button>
      </div>
    </div></div>}

    {toast && <div className={`toast ${toast.error ? "error" : ""}`}>{toast.text}</div>}
  </div></>;
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<AISettings />);

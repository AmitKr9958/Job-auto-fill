/**
 * AI JobPilot Pro 2.0 — Command Center dashboard.
 * One page to manage the entire job search. Distinct visual identity,
 * transparent scoring, and honest "no data / not available" states.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { createRoot } from "react-dom/client";

type Panel = "overview" | "discover" | "jobs" | "companies" | "resume" | "cover" | "applications" | "interview" | "ai" | "assistant";

const NAV: { id: Panel; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "◈" },
  { id: "discover", label: "Discover", icon: "⌕" },
  { id: "jobs", label: "Jobs & Matching", icon: "◉" },
  { id: "companies", label: "Companies", icon: "▣" },
  { id: "resume", label: "Resume", icon: "▤" },
  { id: "cover", label: "Cover Letters", icon: "✉" },
  { id: "applications", label: "Applications", icon: "◫" },
  { id: "interview", label: "Interview Prep", icon: "◎" },
  { id: "assistant", label: "Career Assistant", icon: "✦" },
  { id: "ai", label: "AI Control Center", icon: "⚙" },
];

const css = `
:root{--bg:#0b1220;--surface:#131d31;--surface2:#1b2740;--line:#263556;--text:#e6edf7;--muted:#93a4c0;--accent:#5eead4;--accent2:#818cf8;--amber:#fbbf24;--red:#f87171;--green:#34d399;--radius:12px}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;background:var(--bg);color:var(--text);min-height:100vh;font-size:14px;line-height:1.5}
.app{display:grid;grid-template-columns:236px 1fr;min-height:100vh}
.sidebar{background:linear-gradient(180deg,#101a2e,#0c1424);border-right:1px solid var(--line);padding:22px 14px;position:sticky;top:0;height:100vh;overflow:auto}
.brand{display:flex;align-items:center;gap:10px;padding:4px 10px 20px}
.brand-mark{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,var(--accent),var(--accent2));display:grid;place-items:center;color:#08131f;font-weight:900;font-size:16px}
.brand-name{font-weight:800;letter-spacing:.3px;font-size:15px}
.brand-sub{color:var(--muted);font-size:10px;letter-spacing:1px;text-transform:uppercase}
.nav{display:flex;flex-direction:column;gap:3px}
.nav-item{display:flex;align-items:center;gap:11px;padding:10px 12px;border-radius:9px;color:var(--muted);cursor:pointer;border:1px solid transparent;font-weight:600;font-size:13px;transition:.15s}
.nav-item:hover{background:var(--surface);color:var(--text)}
.nav-item.active{background:var(--surface2);color:var(--accent);border-color:var(--line)}
.nav-icon{width:18px;text-align:center;font-size:15px}
.side-foot{margin-top:24px;padding:12px;border-top:1px solid var(--line);color:var(--muted);font-size:11px}
.main{padding:28px 34px;max-width:1320px;width:100%}
.head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:24px;gap:16px;flex-wrap:wrap}
h1{font-size:25px;font-weight:800;letter-spacing:-.4px}
h2{font-size:16px;font-weight:700;margin-bottom:14px}
.sub{color:var(--muted);font-size:13px;margin-top:4px}
.pill{display:inline-flex;align-items:center;gap:6px;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:11px;color:var(--muted)}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--accent)}
.grid{display:grid;gap:16px}
.g4{grid-template-columns:repeat(4,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:repeat(2,1fr)}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:18px}
.card.hover:hover{border-color:var(--accent2)}
.stat-label{color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.7px}
.stat-value{font-size:30px;font-weight:800;margin-top:6px;letter-spacing:-1px}
.stat-note{font-size:11px;color:var(--muted);margin-top:4px}
.btn{background:var(--accent);color:#06131c;border:none;border-radius:8px;padding:9px 15px;font-weight:700;font-size:12px;cursor:pointer;transition:.15s}
.btn:hover{filter:brightness(1.08)}.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}
.btn.sm{padding:6px 10px;font-size:11px}
input,textarea,select{width:100%;background:var(--bg);border:1px solid var(--line);border-radius:8px;color:var(--text);padding:9px 11px;font-size:13px;font-family:inherit}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--accent2)}
label{display:block;font-size:11px;color:var(--muted);margin:10px 0 5px;text-transform:uppercase;letter-spacing:.6px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.muted{color:var(--muted)}.tiny{font-size:11px}.mono{font-family:ui-monospace,Consolas,monospace;font-size:11px}
.empty{padding:26px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:10px;font-size:13px}
.score{font-weight:800;font-size:13px;padding:3px 8px;border-radius:6px}
.s-excellent{background:rgba(52,211,153,.16);color:var(--green)}
.s-strong{background:rgba(94,234,212,.14);color:var(--accent)}
.s-possible{background:rgba(251,191,36,.15);color:var(--amber)}
.s-low{background:rgba(248,113,113,.14);color:var(--red)}
.job{border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:10px;background:var(--surface)}
.job h3{font-size:14px;font-weight:700}.job .meta{color:var(--muted);font-size:11px;margin-top:3px}
.tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}
.tag{background:var(--surface2);border:1px solid var(--line);border-radius:6px;padding:2px 7px;font-size:10px;color:var(--muted)}
.tag.ok{color:var(--green);border-color:rgba(52,211,153,.3)}
.tag.miss{color:var(--amber);border-color:rgba(251,191,36,.3)}
.bar{height:6px;background:var(--surface2);border-radius:99px;overflow:hidden;margin-top:8px}
.bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.factor{display:grid;grid-template-columns:150px 1fr 52px;gap:10px;align-items:center;margin-top:7px;font-size:11px}
.msg{white-space:pre-wrap;font-size:13px;background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:14px;line-height:1.7}
.chat-in{display:flex;gap:8px;margin-top:12px}
.tabs{display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap}
.tab{background:var(--surface);border:1px solid var(--line);color:var(--muted);border-radius:8px;padding:7px 12px;font-size:12px;cursor:pointer}
.tab.active{color:var(--accent);border-color:var(--accent2)}
.notice{background:rgba(129,140,248,.1);border:1px solid rgba(129,140,248,.3);border-radius:9px;padding:10px 13px;font-size:12px;color:#c7d2fe;margin-bottom:14px}
`

function cat(score: number) {
  return score >= 85 ? "excellent" : score >= 70 ? "strong" : score >= 55 ? "possible" : "low";
}

async function msg(type: string, payload: Record<string, any> = {}) {
  try {
    const r = await chrome.runtime.sendMessage({ type, ...payload });
    return r;
  } catch (e: any) {
    return { success: false, error: e?.message || "handler unavailable", unavailable: true };
  }
}

function Stat({ label, value, note }: { label: string; value: any; note?: string }) {
  return <div className="card"><div className="stat-label">{label}</div><div className="stat-value">{value ?? "—"}</div>{note && <div className="stat-note">{note}</div>}</div>;
}

function Empty({ children }: { children: any }) { return <div className="empty">{children}</div>; }

function Dashboard() {
  const [panel, setPanel] = useState<Panel>("overview");
  const [data, setData] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    const next: any = {};
    const [profile, jobs, apps, analytics, searches, watch, ai] = await Promise.all([
      msg("PROFILE_GET"), msg("JOBPILOT_GET_ALL_JOBS"), msg("APPLICATION_LIST"),
      msg("ANALYTICS_GET"), msg("SEARCH_LIST"), msg("COMPANY_WATCH_LIST"), msg("AI_GET_STATE"),
    ]);
    next.profile = profile?.profile || profile?.data;
    next.jobs = jobs?.data || [];
    next.apps = apps?.data || [];
    next.analytics = analytics?.data;
    next.searches = searches?.data || [];
    next.watch = watch?.data || [];
    next.ai = ai?.data;
    const unavailable = [profile, jobs, apps, analytics, searches, watch, ai].filter(r => r?.unavailable).length;
    if (unavailable) setNotice(`${unavailable} data source(s) not available yet — 2.0 handlers are still being wired. v1 data shown where available.`);
    setData(next); setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const title = NAV.find(n => n.id === panel)?.label || "Overview";
  const stats = data.analytics || {};

  return <>
    <style>{css}</style>
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">JP</div><div><div className="brand-name">JobPilot Pro</div><div className="brand-sub">Command Center · 3.0-rc1</div></div></div>
        <nav className="nav">
          {NAV.map(n => <div key={n.id} className={`nav-item ${n.id === panel ? "active" : ""}`} onClick={() => setPanel(n.id)}><span className="nav-icon">{n.icon}</span>{n.label}</div>)}
        </nav>
        <div className="side-foot">Transparent scoring.<br/>Verified data only.<br/>You approve every submission.</div>
      </aside>
      <main className="main">
        <div className="head">
          <div><h1>{title}</h1><div className="sub">{busy ? "Loading…" : "Your entire job search, in one place."}</div></div>
          <div className="row"><span className="pill"><span className="dot"/>{data.ai?.config?.activeProvider || "AI not configured"}</span><button className="btn ghost sm" onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL("ai-settings.html") })}>AI Model Settings</button><button className="btn ghost sm" onClick={load}>Refresh</button></div>
        </div>
        {notice && <div className="notice">{notice}</div>}

        {panel === "overview" && <>
          <div className="grid g4">
            <Stat label="Applications" value={stats.totalApplications ?? data.apps?.length ?? 0} note="tracked this search" />
            <Stat label="Jobs discovered" value={data.jobs?.length ?? 0} note="saved locally" />
            <Stat label="Response rate" value={stats.responseRate != null ? Math.round(stats.responseRate * 100) + "%" : "—"} note="screening/interview/offer" />
            <Stat label="Companies watched" value={data.watch?.length ?? 0} note="vacancy monitor" />
          </div>
          <div className="grid g2" style={{marginTop:16}}>
            <div className="card"><h2>Today's priorities</h2>{data.jobs?.length ? (data.jobs as any[]).slice(0,5).map((j,i) => <JobRow key={i} job={j} />) : <Empty>No jobs yet. Use Discover to import or detect jobs.</Empty>}</div>
            <div className="card"><h2>Pipeline</h2>{stats.byStatus ? Object.entries(stats.byStatus).map(([k,v]) => <div key={k} className="row" style={{justifyContent:"space-between",padding:"5px 0"}}><span className="muted">{k}</span><b>{String(v)}</b></div>) : <Empty>No application data yet.</Empty>}</div>
          </div>
        </>}

        {panel === "discover" && <Discover data={data} reload={load} />}
        {panel === "jobs" && <Jobs jobs={data.jobs || []} profile={data.profile} />}
        {panel === "companies" && <Companies watch={data.watch || []} jobs={data.jobs || []} />}
        {panel === "resume" && <ResumePanel profile={data.profile} jobs={data.jobs || []} />}
        {panel === "cover" && <CoverPanel jobs={data.jobs || []} profile={data.profile} />}
        {panel === "applications" && <Applications apps={data.apps || []} />}
        {panel === "interview" && <Interview jobs={data.jobs || []} profile={data.profile} />}
        {panel === "assistant" && <Assistant data={data} />}
        {panel === "ai" && <AICenter ai={data.ai} />}
      </main>
    </div>
  </>;
}

function JobRow({ job }: { job: any }) {
  const s = typeof job.matchScore === "number" ? job.matchScore : null;
  return <div className="job"><div className="row" style={{justifyContent:"space-between"}}><h3>{job.title || "Untitled role"}</h3>{s != null && <span className={`score s-${cat(s)}`}>{s}</span>}</div><div className="meta">{job.company || "Unknown company"} · {job.location || "Location not specified"}</div></div>;
}

function Discover({ data, reload }: any) {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const run = async () => {
    const r = await msg("JOB_DISCOVER", { text });
    setResult(r?.success ? `Imported ${r?.data?.jobs?.length ?? 0} job(s).` : (r?.error || "Import failed"));
    if (r?.success) reload();
  };
  return <div className="grid g2">
    <div className="card"><h2>Import jobs you found</h2>
      <p className="muted tiny" style={{marginBottom:10}}>Paste JSON or lines of <span className="mono">Title | Company | URL</span>. Sources without permitted automation are user-assisted only — the extension never auto-scrapes them.</p>
      <textarea rows={9} value={text} onChange={e => setText(e.target.value)} placeholder='Senior Power BI Developer | Acme | https://acme.example/job/1' />
      <div className="row" style={{marginTop:10}}><button className="btn" onClick={run} disabled={!text.trim()}>Import & normalize</button>{result && <span className="tiny muted">{result}</span>}</div>
    </div>
    <div className="card"><h2>Saved searches</h2>
      {(data.searches || []).length ? data.searches.map((s:any,i:number) => <div className="job" key={i}><h3>{s.name}</h3><div className="meta">{(s.query?.titles||[]).join(", ")} · {s.query?.location||"any location"} · {s.schedule?.enabled ? `every ${s.schedule.intervalHours}h` : "manual"}</div></div>) : <Empty>No saved searches yet.</Empty>}
      <p className="muted tiny" style={{marginTop:10}}>Saved searches & scheduling are managed through the Career Assistant and background API.</p>
    </div>
  </div>;
}

function Jobs({ jobs, profile }: any) {
  const [selected, setSelected] = useState<any>(null);
  return <div className="grid g2">
    <div>{jobs.length ? jobs.map((j:any,i:number) => {
      const m = j.match || j.matchResult;
      const s = m?.score ?? j.matchScore;
      return <div className="job hover" key={i} onClick={() => setSelected(m || j)}>
        <div className="row" style={{justifyContent:"space-between"}}><h3>{j.title}</h3>{s != null && <span className={`score s-${cat(s)}`}>{s}</span>}</div>
        <div className="meta">{j.company} · {j.location||"—"} · {j.source||"local"}</div>
        {(m?.matchingSkills||[]).length>0 && <div className="tags">{m.matchingSkills.slice(0,5).map((x:string)=><span key={x} className="tag ok">{x}</span>)}</div>}
      </div>;
    }) : <Empty>No jobs to rank. Detect a job page or import jobs first.</Empty>}</div>
    <div className="card"><h2>Match explanation</h2>
      {selected ? <>
        <div className="row"><b style={{fontSize:22}}>{selected.score ?? "—"}</b><span className={`score s-${cat(selected.score||0)}`}>{cat(selected.score||0)}</span></div>
        {(selected.factors||[]).map((f:any)=><div key={f.factor}><div className="factor"><span className="muted">{f.label}</span><div className="bar"><i style={{width:`${f.score||0}%`}}/></div><span>{Math.round(f.weighted||0)}</span></div><div className="tiny muted" style={{marginLeft:0}}>{f.evidence}</div></div>)}
        {selected.explain && <p className="tiny muted" style={{marginTop:12}}>{selected.explain()}</p>}
      </> : <Empty>Select a job to see the transparent score breakdown.</Empty>}
    </div>
  </div>;
}

function Companies({ watch, jobs }: any) {
  return <div className="card"><h2>Company watchlist</h2>
    {watch.length ? watch.map((w:any,i:number)=><div className="job" key={i}><h3>{w.name}</h3><div className="meta">Following since {w.addedAt?.slice?.(0,10)} · {w.newRoleIds?.length||0} new roles</div></div>) : <Empty>No companies followed. Follow a company from a job card to monitor new vacancies.</Empty>}
    <p className="muted tiny" style={{marginTop:10}}>Company facts are never invented — only information you provide or that appears on an official career page is recorded.</p>
  </div>;
}

function ResumePanel({ profile, jobs }: any) {
  const [job, setJob] = useState("");
  const [out, setOut] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  const optimize = async () => {
    if (inFlight.current || job.trim().length < 20) {
      setError("Enter a job description of at least 20 characters.");
      return;
    }
    inFlight.current = true; setBusy(true); setError(""); setOut(null);
    try {
      const r = await msg("RESUME_OPTIMIZE", { jobDescription: job.trim(), useAI: false });
      if (r?.success) setOut(r.data);
      else setError(r?.error || "Optimization failed.");
    } catch (e: any) {
      setError(e?.message || "Optimization failed.");
    } finally { inFlight.current = false; setBusy(false); }
  };

  return <div className="grid g2">
    <div className="card"><h2>Job-specific optimization</h2>
      <label>Job description</label>
      <textarea rows={10} value={job} onChange={e=>setJob(e.target.value)} placeholder="Paste the job description…" />
      <div className="row" style={{marginTop:10}}>
        <button className="btn" onClick={optimize} disabled={busy || job.trim().length < 20}>{busy ? "Analyzing…" : "Analyze & optimize"}</button>
        {busy && <span className="tiny muted">Working…</span>}
      </div>
      {error && <p className="tiny" style={{color:"var(--red)",marginTop:8}}>{error}</p>}
      <p className="muted tiny" style={{marginTop:10}}>Grounded in your verified profile. Missing keywords are reported, never invented. AI rewriting is off by default.</p>
    </div>
    <div className="card"><h2>Result</h2>
      {out ? <>
        <div className="row" style={{justifyContent:"space-between"}}><span className="stat-label">ATS score</span><b style={{fontSize:20}}>{out.atsScore}</b></div>
        <div className="bar"><i style={{width:`${out.atsScore||0}%`}}/></div>
        <label>Matched keywords</label><div className="tags">{(out.matchedKeywords||[]).map((k:string)=><span key={k} className="tag ok">{k}</span>)}</div>
        <label>Missing keywords (not added)</label><div className="tags">{(out.missingKeywords||[]).map((k:string)=><span key={k} className="tag miss">{k}</span>)}</div>
        <label>Explanations</label><div className="msg tiny">{(out.changes||[]).join("\n")}</div>
      </> : <Empty>Paste a job description to see keyword gaps, ATS score and change explanations.</Empty>}
    </div>
  </div>;
}

function CoverPanel({ jobs, profile }: any) {
  const [job, setJob] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  const gen = async () => {
    if (inFlight.current || job.trim().length < 20) { setError("Enter a job description of at least 20 characters."); return; }
    inFlight.current = true; setBusy(true); setError(""); setDraft("");
    try {
      const r = await msg("COVER_LETTER_GENERATE", { jobDescription: job.trim(), useAI: false });
      if (r?.success) setDraft(r?.data?.content || "");
      else setError(r?.error || "Generation failed.");
    } catch (e: any) { setError(e?.message || "Generation failed."); }
    finally { inFlight.current = false; setBusy(false); }
  };

  return <div className="grid g2">
    <div className="card"><h2>Cover letter</h2><label>Job description</label>
      <textarea rows={10} value={job} onChange={e=>setJob(e.target.value)} placeholder="Paste the job description…" />
      <div className="row" style={{marginTop:10}}><button className="btn" onClick={gen} disabled={busy || job.trim().length < 20}>{busy ? "Generating…" : "Generate"}</button></div>
      {error && <p className="tiny" style={{color:"var(--red)",marginTop:8}}>{error}</p>}
      <p className="muted tiny" style={{marginTop:10}}>Uses only verified profile facts. You can edit the draft below; nothing is saved automatically.</p>
    </div>
    <div className="card"><h2>Draft (editable)</h2>
      {draft ? <textarea rows={14} value={draft} onChange={e=>setDraft(e.target.value)} aria-label="Editable cover letter draft" /> : <Empty>Generated letters use only verified profile data.</Empty>}
    </div>
  </div>;
}

function Applications({ apps }: any) {
  const [filter, setFilter] = useState("");
  const list = (apps || []).filter((a:any)=>!filter || JSON.stringify(a).toLowerCase().includes(filter.toLowerCase()));
  return <div className="card"><div className="row" style={{justifyContent:"space-between",marginBottom:14}}><h2>Application tracker</h2><input style={{width:220}} value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search…"/></div>
    {list.length ? list.map((a:any,i:number)=><div className="job" key={i}><div className="row" style={{justifyContent:"space-between"}}><h3>{a.position || a.title || "Application"}</h3><span className="tag">{a.status||"unknown"}</span></div><div className="meta">{a.company||"—"} · {a.url||"no URL"}</div></div>) : <Empty>No applications recorded.</Empty>}
  </div>;
}

function Interview({ jobs, profile }: any) {
  const [job, setJob] = useState("");
  const [out, setOut] = useState<any>(null);
  const prep = async () => {
    const r = await msg("INTERVIEW_PREP", { jobDescription: job });
    setOut(r?.success ? r.data : { error: r?.error || "Unavailable" });
  };
  return <div className="grid g2">
    <div className="card"><h2>Prepare for an interview</h2><label>Job title / description</label><textarea rows={9} value={job} onChange={e=>setJob(e.target.value)}/><div className="row" style={{marginTop:10}}><button className="btn" onClick={prep} disabled={!job.trim()}>Generate prep</button></div></div>
    <div className="card"><h2>Question bank & learning plan</h2>{out ? <pre className="msg mono">{JSON.stringify(out,null,2)}</pre> : <Empty>Questions are grounded in the job description and your verified profile.</Empty>}</div>
  </div>;
}

function Assistant({ data }: any) {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState("");
  const ask = async () => {
    const r = await msg("ASSISTANT_ASK", { question: q });
    setAnswer(r?.success ? (r?.data?.answer || r?.data) : (r?.error || "Unavailable"));
  };
  const examples = ["Find jobs matching my profile","Which jobs should I apply for today?","Identify my missing skills","Analyse my application performance"];
  return <div className="card"><h2>Career intelligence assistant</h2>
    <p className="muted tiny">Answers are grounded in your local jobs, profile and applications — never invented.</p>
    <div className="tabs">{examples.map(e=><button key={e} className="tab" onClick={()=>setQ(e)}>{e}</button>)}</div>
    <div className="chat-in"><input value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")ask();}} placeholder="Ask about your job search…"/><button className="btn" onClick={ask} disabled={!q.trim()}>Ask</button></div>
    {answer && <div className="msg" style={{marginTop:14}}>{typeof answer === "string" ? answer : JSON.stringify(answer,null,2)}</div>}
  </div>;
}

function AICenter({ ai }: any) {
  const cfg = ai?.config;
  const providers = ai?.providers || [];
  return <div className="card"><h2>Multi-model AI control center</h2>
    <div className="grid g3">
      <Stat label="Active provider" value={cfg?.activeProvider || "—"}/>
      <Stat label="Mode" value={cfg?.mode || "—"}/>
      <Stat label="Fallback" value={cfg?.fallbackProvider || "none"}/>
    </div>
    <h2 style={{marginTop:22}}>Configured providers</h2>
    <div className="grid g3">{providers.map((p:any,i:number)=><div className="job" key={i}><h3>{p.label}</h3><div className="meta">auth: {p.auth} · keys: {p.requiresKey?"yes":"no"} · discovery: {p.supportsDiscovery?"yes":"no"}</div></div>)}</div>
    <p className="muted tiny" style={{marginTop:12}}>Full configuration is in the AI Settings page (linked from the popup). Credentials are encrypted and never sent to websites.</p>
  </div>;
}

createRoot(document.getElementById("root")!).render(<Dashboard />);


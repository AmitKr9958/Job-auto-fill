// Popup UI — compact view for detecting a job, reviewing a form, and autofill.

import { useEffect, useState, useCallback } from "react";
import { getPrefs } from "../lib/storage";
import { APPLICATION_STATUS, AUTOFILL_MODES } from "../lib/types";
import type { JobDetection, FormDetection } from "../lib/types";

function formatSalary(s: string) {
  if (!s) return "—";
  return s.replace(/\$/g, "₹").replace(/\b(\d{1,3})(?=(\d{3})+(?!\d))/g, "$1,");
}

export function Popup() {
  const [job] = useState<JobDetection | null>(null);
  const [form, setForm] = useState<FormDetection | null>(null);
  const [match, setMatch] = useState<number | null>(null);
  const [mode, setMode] = useState<string>("manual");
  const [syncStatus] = useState<string>("Disconnected");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [fieldValues] = useState<Record<string, string>>({});

  const loadPrefs = useCallback(async () => {
    try {
      const p = await getPrefs();
      setMode(p.autofillMode);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadPrefs();
  }, [loadPrefs]);

  const handleDetectJob = useCallback(async () => {
    if (!job) return;
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/ai/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_url: job.url }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json() as any;
      setMatch(data.score ?? null);
      setMessage("Detected. Review fields and match score below.");
    } catch (e: any) {
      setMessage(`Match error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [job]);

  const handleAutofill = useCallback(async () => {
    if (!job || !form) return;
    setLoading(true);
    setMessage("");
    try {
      setStatus("form_detected");
      const res = await fetch(`${import.meta.env.VITE_API_URL}/autofill/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_url: job.url,
          form_fields: form.fields,
          mode,
        }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json() as any;
      setMessage(`Autofill started (form: ${data.form?.id}). Review and submit.`);
      setForm(data.form ?? null);
    } catch (e: any) {
      setMessage(`Autofill error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [job, form, mode]);

  const renderFormFields = () => {
    if (!form) return null;
    const f = form.fields.filter((x) => x.isMatch || x.required);
    return (
      <div className="space-y-3">
        {f.map((field) => (
          <div key={field.id} className="flex items-center justify-between border-b pb-2">
            <div>
              <p className="font-medium text-sm">{field.label}</p>
              <p className="text-xs text-muted-foreground">{field.type} required:{field.required}</p>
            </div>
            <input
              className="border rounded px-2 py-1 text-sm"
              defaultValue={fieldValues[field.id] ?? field.value}
              readOnly
            />
          </div>
        ))}
      </div>
    );
  };

  const syncDot = () =>
    syncStatus === "Synced" ? "🟢" : syncStatus === "Connecting..." ? "🟡" : "🔴";

  return (
    <div className="h-full flex flex-col p-3 space-y-2 bg-background text-foreground">
      <div className="flex items-center gap-2 font-bold text-lg">
        <span className="text-primary">✦</span> JobPilot
      </div>

      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        {syncDot()} {syncStatus}
      </div>

      {/* Detected job */}
      {job && (
        <div className="border rounded p-2 space-y-1 bg-card">
          <p className="font-medium text-sm">{job.title}</p>
          <p className="text-xs text-muted-foreground">{job.company} · {formatSalary(job.salary)}</p>
          <p className="text-xs text-muted-foreground">{job.location}</p>
          <button
            className="mt-1 text-xs bg-primary text-primary-foreground rounded px-2 py-1"
            onClick={handleDetectJob}
            disabled={loading}
          >
            {loading ? "Analyzing…" : "Review & score"}
          </button>
        </div>
      )}

      {match !== null && (
        <div className="text-center text-sm font-semibold text-primary">
          Match {Math.round(match * 100)}%
        </div>
      )}
      {match === null && !job && (
        <div className="text-center text-xs text-muted-foreground">Open a job page to detect.</div>
      )}

      {/* Form */}
      {form && (
        <div className="border rounded p-2 bg-card space-y-2">
          <div className="flex gap-2">
            <select
              className="border rounded px-2 py-1 text-sm flex-1"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              {AUTOFILL_MODES.map((m) => (
                <option key={m} value={m}>{m} mode</option>
              ))}
            </select>
            <button
              className="text-xs bg-primary text-primary-foreground rounded px-2 py-1"
              onClick={handleAutofill}
              disabled={loading}
            >
              {loading ? "Starting…" : "Autofill"}
            </button>
          </div>
          {renderFormFields()}
        </div>
      )}

      {/* Status / message */}
      {status && (
        <div className="text-xs text-muted-foreground">
          Status: {APPLICATION_STATUS[status as keyof typeof APPLICATION_STATUS]}
        </div>
      )}
      {message && <div className="text-xs text-muted-foreground">{message}</div>}

      <button
        className="mt-1 text-xs text-primary border border-primary/30 rounded px-2 py-1"
        onClick={() => window.open("/dashboard", "_blank")}
      >
        Open dashboard
      </button>
    </div>
  );
}

export default function App() {
  return (
    <div className="w-[320px] h-full flex flex-col text-foreground">
      <Popup />
    </div>
  );
}

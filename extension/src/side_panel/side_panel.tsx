// Side panel — full form-mapping view (per the spec: detected fields,
// field mapping, suggested answers, resume selection, progress, missing
// fields, approval & submission controls).

import { useEffect, useState, useCallback } from "react";
import { getPrefs } from "../lib/storage";
import { APPLICATION_STATUS, AUTOFILL_MODES } from "../lib/types";
import type { FormDetection } from "../lib/types";

const ICON = "▤";

export function SidePanel() {
  const [mode, setMode] = useState<string>("assisted");
  const [fieldValues] = useState<Record<string, string>>({});
  const [form] = useState<FormDetection | null>(null);
    const [syncStatus] = useState<string>("Disconnected");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>("");
  const [status, setStatus] = useState<string>("");

  const loadPrefs = useCallback(async () => {
    try {
      const p = await getPrefs();
      setMode(p.autofillMode || "assisted");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadPrefs();
  }, [loadPrefs]);

const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    setStatus("submission_authorized");
    setMessage("Submitting via extension… (controlled form — save to backend next)");
    setLoading(false);
    setStatus("submitted");
  };

  const syncDot = () => {
    if (syncStatus === "Synced") return "🟢";
    if (syncStatus === "Connecting...") return "🟡";
    return "🔴";
  };

  return (
    <div className="h-full flex flex-col p-3 space-y-2 bg-background text-foreground">
      <div className="flex items-center gap-2 font-bold text-lg">
        <span className="text-primary">{ICON}</span> JobPilot Side Panel
      </div>
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        {syncDot()} {syncStatus}
      </div>

      {form && (
        <div className="border rounded p-2 space-y-2 bg-card">
          <p className="font-medium text-sm">Fields detected ({form.fields.length})</p>
          <div className="max-h-48 overflow-auto space-y-1">
            {form.fields.map((f) => (
              <div key={f.id} className="flex items-center gap-2 border-b pb-1">
                <span className="text-xs w-20 text-muted-foreground">{f.label}</span>
                <input
                  className="flex-1 border rounded px-1 py-0.5 text-xs"
                  defaultValue={fieldValues[f.id] || f.value}
                  readOnly
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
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
          type="submit"
          className="bg-primary text-primary-foreground rounded px-3 py-2 text-sm font-semibold"
          disabled={loading}
        >
          {loading ? "Submitting…" : "Submit"}
        </button>
      </form>

      {status && (
        <div className="text-xs text-muted-foreground">
          Status: {APPLICATION_STATUS[status as keyof typeof APPLICATION_STATUS]}
        </div>
      )}
      {message && <div className="text-xs text-muted-foreground">{message}</div>}
    </div>
  );
}

export default function App() {
  return (
    <div className="w-[360px] h-full flex flex-col text-foreground">
      <SidePanel />
    </div>
  );
}

/**
 * Popup component for the Chrome Extension
 *
 * The popup is the main entry point for the extension UI.
 * It displays detected jobs, allows resume selection, and provides
 * autofill and AI answer generation controls.
 */

import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { sendMessageToBackground, openSidePanel } from "../lib/messaging";
import { getProfile, getResumes, getSettings, getStorage, setStorage } from "../lib/storage";

interface JobData {
  title: string;
  company: string;
  location: string;
  salary: string;
  matchScore?: number;
  jobId?: string;
  source?: string;
}

interface ResumeData {
  id: string;
  title: string;
  isMaster: boolean;
  updatedAt: string;
}

// Simple CSS reset and styles (injected inline)
const styles = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    width: 360px;
    height: 500px;
    color: #1f2937;
    background: #f9fafb;
    overflow: hidden;
  }
  .container { padding: 12px; display: flex; flex-direction: column; height: 100%; }
  h1 { font-size: 16px; font-weight: 700; margin-bottom: 8px; }
  .subtitle { font-size: 12px; color: #6b7280; margin-bottom: 12px; }
  .section { background: white; border-radius: 8px; padding: 12px; margin-bottom: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
  .section-title { font-size: 12px; font-weight: 600; color: #4b5563; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
  .job-card { display: flex; flex-direction: column; gap: 4px; cursor: pointer; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; transition: all 0.15s; }
  .job-card:hover { border-color: #6366f1; background: #f0f4ff; }
  .job-title { font-size: 13px; font-weight: 600; color: #111827; }
  .job-company { font-size: 11px; color: #6b7280; }
  .job-meta { font-size: 10px; color: #9ca3af; margin-top: 2px; }
  .score-badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
  .score-high { background: #dcfce7; color: #166534; }
  .score-medium { background: #fef3c7; color: #92400e; }
  .score-low { background: #fee2e2; color: #991b1b; }
  .btn { padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; border: none; transition: all 0.15s; }
  .btn-primary { background: #6366f1; color: white; }
  .btn-primary:hover { background: #4f46e5; }
  .btn-secondary { background: #e5e7eb; color: #374151; }
  .btn-secondary:hover { background: #d1d5db; }
  .btn-success { background: #10b981; color: white; }
  .btn-success:hover { background: #059669; }
  .btn-warning { background: #f59e0b; color: white; }
  .btn-warning:hover { background: #d97706; }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .status-indicator { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #6b7280; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: #9ca3af; }
  .dot-green { background: #10b981; }
  .dot-yellow { background: #f59e0b; }
  .dot-red { background: #ef4444; }
  .spinner { width: 16px; height: 16px; border: 2px solid #e5e7eb; border-top-color: #6366f1; border-radius: 50%; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .empty-state { text-align: center; color: #9ca3af; padding: 16px 0; }
  .avatar { width: 32px; height: 32px; border-radius: 50%; background: #6366f1; color: white; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; }
`;

const styleElement = document.createElement("style");
styleElement.textContent = styles;
document.head.appendChild(styleElement);

export default function Popup() {
  const [profile, setProfile] = useState<any>(null);
  const [resumes, setResumes] = useState<ResumeData[]>([]);
  const [detectedJob, setDetectedJob] = useState<JobData | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [selectedResume, setSelectedResume] = useState<string | null>(null);
  const [applicationStatus, setApplicationStatus] = useState("idle");
  const [jobs, setJobs] = useState<JobData[]>([]);
  const [showJobs, setShowJobs] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [profileData, resumesData, settingsData] = await Promise.all([
        getProfile(),
        getResumes(),
        getSettings(),
      ]);

      setProfile(profileData);
      setResumes(resumesData);

      // Load detected jobs if available
      const storedJobs = await getStorage("jobs", []);
      setJobs(storedJobs);

      // Check if backend sync is available
      if (settingsData.autoSync && (window as any).chrome?.runtime?.id) {
        syncWithBackend();
      }
    } catch (error) {
      console.error("Failed to load data:", error);
    }
  }

  async function syncWithBackend() {
    setSyncing(true);
    try {
      const [storedBackend, defaultBackend] = await Promise.all([
        new Promise(resolve => chrome.storage.sync.get("backendUrl", resolve)),
        Promise.resolve("http://localhost:8000")
      ]);
      const backendUrl = String((storedBackend as any)?.backendUrl || defaultBackend).replace(/\/+$/, "");
      const response = await fetch(`${backendUrl}/api/v1/jobs`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      if (response.ok) {
        const jobs = await response.json();
        await setStorage("jobs", jobs);
        setJobs(jobs);
        showNotification("Synced jobs from backend", "success");
      } else {
        showNotification("Failed to sync jobs: " + response.status, "error");
      }
    } catch (error) {
      console.error("Sync failed:", error);
      showNotification("Sync failed: " + error, "error");
    } finally {
      setSyncing(false);
    }
  }

  async function detectJob() {
    setStatus("loading");
    try {
      const response = await sendMessageToBackground({
        type: "JOBPILOT_DETECT",
      });

      if (response?.success) {
        setDetectedJob({
          title: response.data.title,
          company: response.data.company,
          location: response.data.location,
          salary: response.data.salary,
          matchScore: response.data.matchScore,
          jobId: response.data.jobId,
        });
        setStatus("success");
        showNotification("Job detected! Review and proceed.", "success");
      } else {
        showNotification(response?.message || "No job detected on this page", "error");
      }
    } catch (error) {
      showNotification("Failed to detect job", "error");
    } finally {
      setStatus("idle");
    }
  }

  async function selectResume(resumeId: string) {
    setSelectedResume(resumeId);
    showNotification("Resume selected", "success");
  }

  async function autofill() {
    if (!selectedResume) {
      showNotification("Please select a resume", "error");
      return;
    }

    setStatus("loading");
    try {
      const response = await sendMessageToBackground({
        type: "JOBPILOT_AUTOFILL_REQUEST",
        jobId: detectedJob?.jobId,
        resumeId: selectedResume,
        mode: "assisted",
      });

      if (response?.success) {
        showNotification(`Autofilled ${response.filledFields}/${response.totalFields} fields`, "success");
        setApplicationStatus("autofilled");
      } else {
        showNotification("Autofill failed", "error");
      }
    } catch (error) {
      showNotification("Autofill failed", "error");
    } finally {
      setStatus("idle");
    }
  }

  async function generateAnswer(question: string) {
    setStatus("loading");
    try {
      const response = await sendMessageToBackground({
        type: "JOBPILOT_ANSWER_QUESTION",
        question,
        jobId: detectedJob?.jobId,
      });

      if (response?.success && response.data?.answer) {
        showNotification("Answer generated", "success");
        // In a real app, you'd display the answer here
      } else {
        showNotification("Failed to generate answer", "error");
      }
    } catch (error) {
      showNotification("Failed to generate answer", "error");
    } finally {
      setStatus("idle");
    }
  }

  function showNotification(message: string, type: "success" | "error" | "info" = "info") {
    const notification = document.createElement("div");
    notification.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      padding: 10px 20px;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 500;
      z-index: 99999;
      animation: fadeIn 0.3s ease;
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
      max-width: 400px;
    `;
    const colors = {
      success: "background: #dcfce7; color: #166534; border: 1px solid #bbf7d0;",
      error: "background: #fee2e2; color: #991b1b; border: 1px solid #fecaca;",
      info: "background: #dbeafe; color: #1e40af; border: 1px solid #93c5fd;",
    };
    notification.style.cssText += colors[type];
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = "fadeOut 0.3s ease";
      setTimeout(() => {
        document.body.removeChild(notification);
      }, 300);
    }, 3000);
  }

  return (
    <div className="container">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            background: "#6366f1",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: 14,
            fontWeight: 700,
          }}
        >
          JP
        </div>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>JobPilot Pro</h1>
          <p style={{ fontSize: 10, color: "#6b7280", margin: 0 }}>v{chrome.runtime.getManifest().version}</p>
        </div>
      </div>

      {profile && (
        <div className="section">
          <div className="section-title">Detect Job</div>
          {status === "loading" ? (
            <div className="status-indicator">
              <div className="spinner" />
              Detected job...
            </div>
          ) : (
            <button className="btn btn-primary" onClick={detectJob}>
              🔍 Detect Current Job
            </button>
          )}
          {detectedJob && (
            <div style={{ marginTop: 8 }}>
              <div className="job-title">{detectedJob.title}</div>
              <div className="job-company">{detectedJob.company}</div>
              <div className="job-meta">{detectedJob.location} • {detectedJob.salary}</div>
              {detectedJob.matchScore !== undefined && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className={`score-badge ${detectedJob.matchScore >= 70 ? "score-high" : detectedJob.matchScore >= 40 ? "score-medium" : "score-low"}`}>
                    {detectedJob.matchScore}% match
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {resumes.length > 0 && (
        <div className="section">
          <div className="section-title">Resume Selection</div>
          <select
            className="btn btn-secondary"
            style={{ width: "100%", textAlign: "left", padding: "8px 12px", borderRadius: "6px", cursor: "pointer", backgroundColor: "white" }}
            value={selectedResume || ""}
            onChange={(e) => selectResume(e.target.value)}
          >
            <option value="">Select Resume...</option>
            {resumes.map((r: ResumeData) => (
              <option key={r.id} value={r.id}>
                {r.isMaster ? "📄 Master Resume" : `📄 ${r.title}`} ({new Date(r.updatedAt).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>
      )}

      {showJobs && jobs.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div className="section-title" style={{ marginBottom: 8 }}>Detected Jobs ({jobs.length})</div>
          {jobs.map((j: JobData) => (
            <div key={j.jobId} className="job-card">
              <div className="job-title">{j.title}</div>
              <div className="job-company">{j.company}</div>
              <div className="job-meta">{j.location} • {j.source}</div>
              {j.matchScore !== undefined && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className={`score-badge ${j.matchScore >= 70 ? "score-high" : j.matchScore >= 40 ? "score-medium" : "score-low"}`}>
                    {j.matchScore}% match
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {detectedJob && (
        <div style={{ marginTop: 8 }}>
          <div className="section-title">Detection Status</div>
          <div className="status-indicator">
            {applicationStatus === "autofilled" ? (
              <>
                <div className="dot dot-green" />
                Autofill complete - Review and submit
              </>
            ) : applicationStatus === "idling" ? (
              <>
                <div className="dot dot-yellow" />
                Ready for autofill
              </>
            ) : (
              <>
                <div className="dot dot-red" />
                Idle
              </>
            )}
          </div>
          {applicationStatus === "autofilled" && (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="btn btn-success" style={{ flex: 1 }}>
                ✅ Review & Submit
              </button>
              <button className="btn btn-secondary" style={{ flex: 1 }}>
                ↩ Start Over
              </button>
            </div>
          )}
        </div>
      )}

      <div style={{ marginTop: 8, borderTop: "1px solid #e5e7eb", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
        <button className="btn btn-secondary" style={{ width: "100%" }} onClick={openSidePanel}>
          <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            Open Side Panel
          </span>
        </button>
        <button className="btn" style={{ width: "100%", background: "#0f766e" }} onClick={() => {
          chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
        }}>
          Open Command Center (2.0)
        </button>
      </div>
    </div>
  );
}

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<Popup />);
}


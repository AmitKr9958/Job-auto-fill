/**
 * Side Panel component for the Chrome Extension
 *
 * The side panel provides a larger interface for:
 * - Job details and matching
 * - Field mapping
 * - AI answer generation
 * - Autofill controls
 * - Application tracking
 */

import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { sendMessageToBackground, openSidePanel } from "../lib/messaging";
import { getProfile, getResumes, getStorage, setStorage } from "../lib/storage";

// Simple CSS reset and styles
const styles = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    width: 400px;
    height: 600px;
    color: #1f2937;
    background: #f9fafb;
  }
  .container { padding: 16px; height: 100%; overflow-y: auto; }
  h1 { font-size: 18px; font-weight: 700; margin-bottom: 12px; }
  .section { background: white; border-radius: 10px; padding: 16px; margin-bottom: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.1); }
  .section-title { font-size: 13px; font-weight: 600; color: #4b5563; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
  .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .section-title-left { font-size: 14px; font-weight: 600; color: #111827; }
  .section-actions { display: flex; gap: 8px; }
  .job-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; cursor: pointer; transition: all 0.15s; }
  .job-card:hover { border-color: #6366f1; background: #f0f4ff; }
  .job-title { font-size: 14px; font-weight: 600; color: #111827; margin-bottom: 4px; }
  .job-company { font-size: 12px; color: #6b7280; margin-bottom: 8px; }
  .job-meta { font-size: 11px; color: #9ca3af; }
  .score-badge { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; }
  .score-high { background: #dcfce7; color: #166534; }
  .score-medium { background: #fef3c7; color: #92400e; }
  .score-low { background: #fee2e2; color: #991b1b; }
  .btn { padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 600; cursor: pointer; border: none; transition: all 0.15s; }
  .btn-primary { background: #6366f1; color: white; }
  .btn-primary:hover { background: #4f46e5; }
  .btn-secondary { background: #e5e7eb; color: #374151; }
  .btn-secondary:hover { background: #d1d5db; }
  .btn-success { background: #10b981; color: white; }
  .btn-success:hover { background: #059669; }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .spinner { width: 18px; height: 18px; border: 2px solid #e5e7eb; border-top-color: #6366f1; border-radius: 50%; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .form-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
  .form-field label { font-size: 12px; font-weight: 500; color: #4b5563; }
  .form-field input, .form-field textarea, .form-field select {
    padding: 8px 10px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 13px;
    width: 100%;
    background: white;
  }
  .form-field input:focus, .form-field textarea:focus, .form-field select:focus {
    border-color: #6366f1;
    outline: none;
    box-shadow: 0 0 0 2px rgba(99,102,241,0.1);
  }
  .field-status { display: flex; align-items: center; gap: 6px; font-size: 11px; padding: 4px 0; }
  .status-dot { width: 6px; height: 6px; border-radius: 50%; }
  .status-dot.green { background: #10b981; }
  .status-dot.yellow { background: #f59e0b; }
  .status-dot.red { background: #ef4444; }
  .empty-state { text-align: center; color: #9ca3af; padding: 20px 0; }
  .empty-icon { font-size: 32px; margin-bottom: 8px; opacity: 0.5; }
  .toast { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); padding: 12px 20px; border-radius: 8px; font-size: 14px; font-weight: 500; z-index: 99999; animation: fadeIn 0.3s ease; box-shadow: 0 4px 12px rgba(0,0,0,0.2); max-width: 400px; }
  .toast.success { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
  .toast.error { background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
  .toast.info { background: #dbeafe; color: #1e40af; border: 1px solid #93c5fd; }
  .toast.hide { animation: fadeOut 0.3s ease; }
  @keyframes fadeIn { from { opacity: 0; transform: translateX(-50%) translateY(10px); } to { opacity: 1; transform: translateX(-50%) translateY(0); } }
  @keyframes fadeOut { from { opacity: 1; transform: translateX(-50%) translateY(0); } to { opacity: 0; transform: translateX(-50%) translateY(-10px); } }
  .modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000; }
  .modal-content { background: white; border-radius: 12px; padding: 20px; max-width: 500px; width: 90%; max-height: 90%; overflow-y: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.2); }
  .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .modal-header h2 { font-size: 16px; font-weight: 700; margin: 0; }
  .modal-header button { background: none; border: none; font-size: 18px; cursor: pointer; color: #6b7280; }
  .modal-header button:hover { color: #111827; }
  .field-row { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
  .field-row input { flex: 1; }
  .field-row .field-name { font-size: 11px; color: #6b7280; min-width: 100px; }
  .profile-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  @media (max-width: 600px) { .profile-grid { grid-template-columns: 1fr; } }
  .badge { padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 700; }
  .badge-success { background: #dcfce7; color: #166534; }
  .badge-info { background: #dbeafe; color: #1e40af; }
  .badge-warning { background: #fef3c7; color: #92400e; }
  .badge-error { background: #fee2e2; color: #991b1b; }
`;

const styleElement = document.createElement("style");
styleElement.textContent = styles;
document.head.appendChild(styleElement);

export default function SidePanel() {
  const [profile, setProfile] = useState<any>(null);
  const [resumes, setResumes] = useState<any[]>([]);
  const [detectedJob, setDetectedJob] = useState<any>(null);
  const [fieldMappings, setFieldMappings] = useState<any[]>([]);
  const [showFillModal, setShowFillModal] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [status, setStatus] = useState<"idle" | "identifying" | "mapping" | "filling" | "complete" | "error">("idle");
  const [jobs, setJobs] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [profileData, resumesData, jobsData] = await Promise.all([
        getProfile(),
        getResumes(),
        getStorage("jobs", []),
      ]);

      setProfile(profileData);
      setResumes(resumesData);
      setJobs(jobsData);

      // Check for detected job
      const lastJob = jobsData.find((j: any) => j.detectedAt);
      if (lastJob) {
        setDetectedJob(lastJob);
      }
    } catch (error) {
      console.error("Failed to load data:", error);
    }
  }

  async function detectAndMatch() {
    setIsDetecting(true);
    setStatus("identifying");
    try {
      const response = await sendMessageToBackground({
        type: "JOBPILOT_DETECT",
      });

      if (response?.success && response.data) {
        setDetectedJob(response.data);
        const job = response.data;

        // Detect form fields
        const fieldsResponse = await sendMessageToBackground({
          type: "JOBPILOT_DETECT_FIELDS",
        });
        const fields = fieldsResponse?.data || [];

        // Map profile to fields
        const mappings = mapProfileToFields(profile, fields);

        setFieldMappings(mappings);
        setStatus("mapping");
        setShowFillModal(true);

        // Send job data to background
        await sendMessageToBackground({
          type: "JOBPILOT_SET_JOB",
          job,
        });

        // Send mappings to background
        await sendMessageToBackground({
          type: "JOBPILOT_SET_FIELD_MAPPINGS",
          mappings,
        });

        // Show notification
        const matchScore = job.matchScore?.toFixed(0) || "50";
        showToast(`Job detected! ${matchScore}% match`, "success");
      } else {
        showToast(response?.message || "No job detected on this page", "error");
      }
    } catch (error) {
      showToast("Detection failed", "error");
    } finally {
      setIsDetecting(false);
    }
  }

  function mapProfileToFields(profile: any, fields: any[]): any[] {
    const mappings = [];

    // Map basic fields
    const profileFields = [
      { key: "fullName", value: profile.fullName || profile.name },
      { key: "email", value: profile.email },
      { key: "phone", value: profile.phone },
      { key: "location", value: profile.location },
      { key: "currentDesignation", value: profile.currentDesignation },
      { key: "company", value: profile.currentCompany },
      { key: "totalExperience", value: profile.totalExperience },
      { key: "relevantExperience", value: profile.relevantExperience },
      { key: "education", value: profile.education },
      { key: "linkedInUrl", value: profile.linkedInUrl },
      { key: "portfolio", value: profile.portfolio },
      { key: "noticePeriod", value: profile.noticePeriod },
      { key: "expectedSalary", value: profile.expectedSalary },
    ];

    for (const pf of profileFields) {
      const field = fields.find((f: any) => f.name === pf.key && f.type !== "date");
      if (field) {
        mappings.push({ fieldId: field.id, fieldName: field.name, value: pf.value, filled: false });
      }
    }

    // Handle date fields
    const dateFields = fields.filter((f: any) => f.type === "date");
    for (const df of dateFields) {
      const existing = mappings.find((m: any) => m.fieldId === df.id);
      if (!existing) {
        mappings.push({ fieldId: df.id, fieldName: df.name, value: "", filled: false });
      }
    }

    return mappings;
  }

  async function autofill() {
    if (fieldMappings.length === 0) {
      showToast("No fields to autofill", "error");
      return;
    }

    setIsFilling(true);
    setStatus("filling");
    try {
      const response = await sendMessageToBackground({
        type: "JOBPILOT_AUTOFILL",
        mappings: fieldMappings,
      });

      if (response?.success) {
        setStatus("complete");
        showToast(`Autofilled ${response.filledFields} fields`, "success");
        // Update field statuses
        setFieldMappings((prev) =>
          prev.map((m) => ({ ...m, filled: true }))
        );
      } else {
        showToast("Autofill failed", "error");
        setStatus("error");
      }
    } catch (error) {
      showToast("Autofill failed", "error");
      setStatus("error");
    } finally {
      setIsFilling(false);
    }
  }

  async function generateAnswer() {
    if (!answer) return;

    setStatus("filling");
    try {
      const response = await sendMessageToBackground({
        type: "JOBPILOT_ANSWER_QUESTION",
        question: answer,
        jobId: detectedJob?.id,
        profile,
      });

      if (response?.success && response.data?.answer) {
        setAnswer(response.data.answer);
        showToast("Answer generated successfully", "success");
      } else {
        showToast("Failed to generate answer", "error");
      }
    } catch (error) {
      showToast("Failed to generate answer", "error");
    } finally {
      setStatus("complete");
    }
  }

  function showToast(message: string, type: "success" | "error" | "info" = "info") {
    const existingToast = document.querySelector(".toast");
    if (existingToast) {
      existingToast.remove();
    }

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("hide");
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }

  return (
    <div className="container">
      <h1>JobPilot Pro</h1>

      {!detectedJob && (
        <div className="section">
          <div className="section-header">
            <span className="section-title-left">Detected Job</span>
            <button className="btn btn-secondary" onClick={() => window.close()} style={{padding: "4px 8px"}}>✕</button>
          </div>
          <button className="btn btn-primary" onClick={detectAndMatch} disabled={isDetecting}>
            {isDetecting ? (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div className="spinner" />
                Detecting...
              </div>
            ) : (
              "🔍 Detect Job"
            )}
          </button>
          <p style={{ fontSize: "11px", color: "#9ca3af", marginTop: "8px" }}>
            Click to detect a job on the current page
          </p>
        </div>
      )}

      {detectedJob && (
        <>
          <div className="section">
            <div className="section-header">
              <span className="section-title-left">Job Details</span>
              <button className="btn btn-secondary" onClick={() => window.close()} style={{padding: "4px 8px"}}>✕</button>
            </div>
            <div className="job-title">{detectedJob.title}</div>
            <div className="job-company">{detectedJob.company}</div>
            {detectedJob.location && <div className="job-meta">📍 {detectedJob.location}</div>}
            {detectedJob.salary && <div className="job-meta">💰 {detectedJob.salary}</div>}
            <div className="job-meta">📅 {new Date(detectedJob.detectedAt).toLocaleDateString()}</div>

            {detectedJob.matchScore !== undefined && (
              <div className="job-meta" style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
                <span className={`score-badge ${detectedJob.matchScore >= 70 ? "score-high" : detectedJob.matchScore >= 40 ? "score-medium" : "score-low"}`}>
                  Match Score: {detectedJob.matchScore}%
                </span>
              </div>
            )}
          </div>

          <div className="section">
            <div className="section-header">
              <span className="section-title-left">Loaded Resumes</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {resumes.map((r: any) => (
                <div key={r.id} className="job-card" style={{padding: "8px", cursor: "default"}}>
                  <div style={{fontSize: "12px", fontWeight: 600}}>{r.isMaster ? "📄 Master" : "📄 " + r.title}</div>
                  <div style={{fontSize: "10px", color: "#9ca3af"}}>Updated: {new Date(r.updatedAt).toLocaleDateString()}</div>
                </div>
              ))}
            </div>
            {resumes.length === 0 && (
              <div className="empty-state" style={{padding: "12px 0"}}>
                <div className="empty-icon">📄</div>
                No resumes loaded. Load a resume from the extension.
              </div>
            )}
          </div>

          <div className="section">
            <div className="section-header">
              <span className="section-title-left">Autofill Actions</span>
            </div>
            <div style={{display: "flex", flexDirection: "column", gap: "8px"}}>
              <button className="btn btn-success" onClick={autofill} disabled={isFilling || status === "complete"}>
                {isFilling ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div className="spinner" />
                    Filling...
                  </div>
                ) : status === "complete" ? (
                  "✓ Already autofilled"
                ) : (
                  "✏️ Auto-fill application form"
                )}
              </button>

              {fieldMappings.length > 0 && fieldMappings.some((m: any) => !m.filled) && (
                <button className="btn btn-primary" onClick={() => setShowFillModal(true)}>
                  🔍 Review field mappings
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {showFillModal && fieldMappings.length > 0 && (
        <div className="modal" onClick={() => setShowFillModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Review Field Mappings</h2>
              <button onClick={() => setShowFillModal(false)}>✕</button>
            </div>

            <div style={{maxHeight: "50vh", overflowY: "auto"}}>
              {fieldMappings.map((m: any, idx: number) => (
                <div key={idx} className="field-row">
                  <span className="field-name">{m.fieldName}</span>
                  <input
                    type="text"
                    defaultValue={m.value}
                    placeholder="Enter value or leave blank"
                    style={{marginLeft: "8px"}}
                  />
                  <span
                    className={`status-dot ${m.filled ? "green" : "yellow"}`}
                    title={m.filled ? "Filled" : "Pending"}
                  />
                </div>
              ))}
            </div>

            <div style={{display: "flex", gap: "12px", marginTop: "16px", justifyContent: "flex-end"}}>
              <button
                className="btn btn-secondary"
                onClick={() => setShowFillModal(false)}
                disabled={isFilling}
              >
                Cancel
              </button>
              <button
                className="btn btn-success"
                onClick={autofill}
                disabled={isFilling || fieldMappings.every((m: any) => !m.value)}
              >
                {isFilling ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div className="spinner" />
                    Filling...
                  </div>
                ) : (
                  "✓ Autofill Form"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{marginTop: "auto", paddingTop: "12px", borderTop: "1px solid #e5e7eb"}}>
        <button className="btn btn-secondary" onClick={() => window.close()} style={{width: "100%"}}>
          Close Side Panel
        </button>
      </div>
    </div>
  );
}

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<SidePanel />);
}

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";

interface Resume {
  id: number;
  title: string;
  file_type: string;
  status: string;
  word_count?: number | null;
  is_master: boolean;
  created_at?: string | null;
}

interface Profile {
  full_name: string;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  headline?: string | null;
  total_experience_years?: number | null;
  relevant_experience_years?: number | null;
  bio_summary?: string | null;
  linkedin_url?: string | null;
  portfolio_url?: string | null;
}

interface Skill {
  id: number;
  name: string;
  category?: string | null;
  proficiency: number;
}

interface WorkExperience {
  id: number;
  company: string;
  designation: string;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

interface OptimizeResult {
  optimized_sections: Record<string, unknown>;
  revision_notes: string;
  matched_skills: string[];
  missing_skills: string[];
  provider: string;
  model?: string | null;
  latency_seconds: number;
}

const emptyProfile: Profile = {
  full_name: "",
  email: "",
  phone: "",
  location: "",
  headline: "",
  bio_summary: "",
  linkedin_url: "",
  portfolio_url: "",
};

export default function ResumePage() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [experience, setExperience] = useState<WorkExperience[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [skillName, setSkillName] = useState("");
  const [work, setWork] = useState({
    company: "",
    designation: "",
    location: "",
    start_date: "",
    end_date: "",
  });
  const [optimizeOpen, setOptimizeOpen] = useState(false);
  const [optimizeJob, setOptimizeJob] = useState({ title: "", description: "" });
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeResult, setOptimizeResult] = useState<OptimizeResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [resumeResult, profileResult, skillResult, workResult] =
      await Promise.allSettled([
        api<{ items: Resume[] }>("/api/v1/resumes?is_master=true"),
        api<Profile>("/api/v1/users/me/profile"),
        api<{ items: Skill[] }>("/api/v1/users/me/skills"),
        api<{ items: WorkExperience[] }>("/api/v1/users/me/work-experience"),
      ]);
    if (resumeResult.status === "fulfilled") setResumes(resumeResult.value.items);
    if (profileResult.status === "fulfilled") setProfile(profileResult.value);
    if (skillResult.status === "fulfilled") setSkills(skillResult.value.items);
    if (workResult.status === "fulfilled") setExperience(workResult.value.items);
    const failure = [resumeResult, skillResult, workResult].find(
      (result) => result.status === "rejected",
    );
    if (failure && failure.status === "rejected") {
      const reason = failure.reason;
      if (!(reason instanceof ApiError && reason.status === 404)) {
        setError(reason instanceof ApiError ? reason.detail : "Could not load resume data.");
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadResume(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF, DOCX or TXT file first.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("title", file.name.replace(/\.[^.]+$/, "") || "Uploaded Resume");
      const uploaded = await api<Resume>(
        "/api/v1/resumes/upload",
        { method: "POST", body: form },
        120_000,
      );
      setNotice(
        `Parsed “${uploaded.title}”. Review the extracted profile below and correct anything that is wrong.`,
      );
      setFile(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!profile.full_name.trim()) {
      setError("Full name is required by the profile schema.");
      return;
    }
    setSavingProfile(true);
    setError("");
    setNotice("");
    try {
      await api<Profile>("/api/v1/users/me/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...profile,
          total_experience_years: profile.total_experience_years
            ? Number(profile.total_experience_years)
            : null,
          relevant_experience_years: profile.relevant_experience_years
            ? Number(profile.relevant_experience_years)
            : null,
        }),
      });
      setNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Profile could not be saved.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function addSkill(event: React.FormEvent) {
    event.preventDefault();
    if (!skillName.trim()) return;
    try {
      await api<Skill>("/api/v1/users/me/skills", {
        method: "POST",
        body: JSON.stringify({ name: skillName.trim(), proficiency: 3 }),
      });
      setSkillName("");
      const result = await api<{ items: Skill[] }>("/api/v1/users/me/skills");
      setSkills(result.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Skill could not be added.");
    }
  }

  async function removeSkill(id: number) {
    try {
      await api(`/api/v1/users/me/skills/${id}`, { method: "DELETE" });
      setSkills((current) => current.filter((skill) => skill.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Skill could not be removed.");
    }
  }

  async function addWork(event: React.FormEvent) {
    event.preventDefault();
    if (!work.company.trim() || !work.designation.trim()) {
      setError("Company and designation are required for work experience.");
      return;
    }
    try {
      await api<WorkExperience>("/api/v1/users/me/work-experience", {
        method: "POST",
        body: JSON.stringify({
          company: work.company.trim(),
          designation: work.designation.trim(),
          location: work.location || null,
          start_date: work.start_date || null,
          end_date: work.end_date || null,
        }),
      });
      setWork({ company: "", designation: "", location: "", start_date: "", end_date: "" });
      const result = await api<{ items: WorkExperience[] }>(
        "/api/v1/users/me/work-experience",
      );
      setExperience(result.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Work experience could not be added.");
    }
  }

  async function optimize() {
    const resume = resumes[0];
    if (!resume) {
      setError("Upload a resume before tailoring it.");
      return;
    }
    if (!optimizeJob.title.trim() || !optimizeJob.description.trim()) {
      setError("A target title and job description are required.");
      return;
    }
    setOptimizing(true);
    setError("");
    setOptimizeResult(null);
    try {
      const result = await api<OptimizeResult>(
        `/api/v1/resumes/${resume.id}/optimize`,
        {
          method: "POST",
          body: JSON.stringify({
            job_title: optimizeJob.title,
            job_description: optimizeJob.description,
            profile: {
              ...profile,
              skills: skills.map((skill) => skill.name),
            },
          }),
        },
        320_000,
      );
      setOptimizeResult(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "AI tailoring failed.");
    } finally {
      setOptimizing(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Resume studio"
        description="Upload, parse, correct and tailor. Extracted values are shown for review — nothing is silently treated as fact."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {notice ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      ) : null}

      {loading ? (
        <Loading label="Loading resume data…" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="space-y-6">
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2 className="font-semibold">Upload a resume</h2>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                PDF, DOCX or TXT up to 10 MB. Files are stored under your user scope and
                parsed locally on the backend.
              </p>
              <form onSubmit={uploadResume} className="mt-4 space-y-3">
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={(event) => setFile(event.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-indigo-700"
                  aria-label="Resume file"
                />
                <button type="submit" disabled={uploading || !file} className={buttonPrimary}>
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  )}
                  {uploading ? "Uploading and parsing…" : "Upload and parse"}
                </button>
              </form>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-medium text-slate-700">Stored resumes</h3>
                {resumes.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No resume uploaded yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {resumes.map((resume) => (
                      <li key={resume.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
                        <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{resume.title}</p>
                          <p className="text-xs text-slate-500">
                            {resume.file_type.toUpperCase()} · {resume.word_count ?? 0} words ·{" "}
                            {resume.created_at?.slice(0, 10) || "—"}
                          </p>
                        </div>
                        <Badge tone={resume.status === "ready" ? "green" : "amber"}>
                          {resume.status}
                        </Badge>
                        <a
                          href="#"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100"
                          aria-label={`Download ${resume.title}`}
                          onClick={(event) => {
                            event.preventDefault();
                            void downloadResume(
                              resume.id,
                              resume.title,
                              resume.file_type,
                            ).catch((err) =>
                              setError(err instanceof ApiError ? err.detail : "Download failed."),
                            );
                          }}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="font-semibold">Profile</h2>
              <p className="mt-1 text-sm text-slate-500">
                These fields drive matching and the extension&apos;s autofill answers.
              </p>
              <form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Full name</span>
                  <input
                    required
                    value={profile.full_name}
                    onChange={(event) => setProfile({ ...profile, full_name: event.target.value })}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
                  <input
                    type="email"
                    value={profile.email || ""}
                    onChange={(event) => setProfile({ ...profile, email: event.target.value })}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Phone</span>
                  <input
                    value={profile.phone || ""}
                    onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Location</span>
                  <input
                    value={profile.location || ""}
                    onChange={(event) => setProfile({ ...profile, location: event.target.value })}
                    className={inputClass}
                    placeholder="Delhi NCR, India"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Headline</span>
                  <input
                    value={profile.headline || ""}
                    onChange={(event) => setProfile({ ...profile, headline: event.target.value })}
                    className={inputClass}
                    placeholder="Power BI Lead"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Total years</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={profile.total_experience_years ?? ""}
                    onChange={(event) =>
                      setProfile({ ...profile, total_experience_years: event.target.value ? Number(event.target.value) : null })
                    }
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Relevant years</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={profile.relevant_experience_years ?? ""}
                    onChange={(event) =>
                      setProfile({ ...profile, relevant_experience_years: event.target.value ? Number(event.target.value) : null })
                    }
                    className={inputClass}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Summary</span>
                  <textarea
                    rows={4}
                    value={profile.bio_summary || ""}
                    onChange={(event) => setProfile({ ...profile, bio_summary: event.target.value })}
                    className={inputClass}
                  />
                </label>
                <div className="sm:col-span-2">
                  <button type="submit" disabled={savingProfile} className={buttonPrimary}>
                    {savingProfile ? "Saving…" : "Save profile"}
                  </button>
                </div>
              </form>
            </Card>

            <Card className="p-5">
              <h2 className="font-semibold">Skills</h2>
              <form onSubmit={addSkill} className="mt-3 flex gap-2">
                <input
                  value={skillName}
                  onChange={(event) => setSkillName(event.target.value)}
                  className={inputClass}
                  placeholder="Add a skill"
                  aria-label="Skill name"
                />
                <button type="submit" className={buttonSecondary}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </form>
              {skills.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No skills recorded yet.</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {skills.map((skill) => (
                    <li key={skill.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs">
                      {skill.name}
                      <button
                        type="button"
                        onClick={() => void removeSkill(skill.id)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label={`Remove ${skill.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="p-5">
              <h2 className="font-semibold">Work experience</h2>
              <form onSubmit={addWork} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  className={inputClass}
                  placeholder="Company"
                  value={work.company}
                  onChange={(event) => setWork({ ...work, company: event.target.value })}
                  aria-label="Company"
                />
                <input
                  className={inputClass}
                  placeholder="Designation"
                  value={work.designation}
                  onChange={(event) => setWork({ ...work, designation: event.target.value })}
                  aria-label="Designation"
                />
                <input
                  className={inputClass}
                  placeholder="Location"
                  value={work.location}
                  onChange={(event) => setWork({ ...work, location: event.target.value })}
                  aria-label="Work location"
                />
                <button type="submit" className={buttonSecondary}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add experience
                </button>
              </form>
              {experience.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No work history yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {experience.map((item) => (
                    <li key={item.id} className="rounded-lg border border-slate-200 p-2 text-sm">
                      <p className="font-medium">{item.designation}</p>
                      <p className="text-xs text-slate-500">
                        {item.company} · {item.location || "Not provided"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h2 className="font-semibold">Tailor with AI</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOptimizeOpen((value) => !value)}
                  className="text-sm font-medium text-indigo-700 hover:underline"
                >
                  {optimizeOpen ? "Hide" : "Open"}
                </button>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Local Ollama by default. The first request loads the model and may take minutes.
              </p>
              {optimizeOpen ? (
                <div className="mt-4 space-y-3">
                  <input
                    className={inputClass}
                    placeholder="Target job title"
                    value={optimizeJob.title}
                    onChange={(event) => setOptimizeJob({ ...optimizeJob, title: event.target.value })}
                    aria-label="Target job title"
                  />
                  <textarea
                    rows={6}
                    className={inputClass}
                    placeholder="Paste the job description"
                    value={optimizeJob.description}
                    onChange={(event) => setOptimizeJob({ ...optimizeJob, description: event.target.value })}
                    aria-label="Target job description"
                  />
                  <button type="button" onClick={() => void optimize()} disabled={optimizing} className={buttonPrimary}>
                    {optimizing ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    )}
                    {optimizing ? "Generating…" : "Generate tailored version"}
                  </button>
                </div>
              ) : null}

              {optimizeResult ? (
                <div className="mt-4 rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={optimizeResult.provider === "template" ? "amber" : "green"}>
                      {optimizeResult.provider}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      {optimizeResult.model || "no model"} ·{" "}
                      {optimizeResult.latency_seconds.toFixed(1)}s
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{optimizeResult.revision_notes}</p>
                  <pre className="jp-scrollbar mt-2 max-h-72 overflow-auto rounded bg-slate-50 p-2 text-xs text-slate-700">
                    {JSON.stringify(optimizeResult.optimized_sections, null, 2)}
                  </pre>
                  {optimizeResult.missing_skills.length ? (
                    <p className="mt-2 text-xs text-amber-700">
                      Missing: {optimizeResult.missing_skills.join(", ")}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </Card>

            <Card className="p-5">
              <h2 className="font-semibold">Privacy</h2>
              <p className="mt-1 text-sm text-slate-500">
                With local Ollama, resume text never leaves this computer. A hosted
                provider is used only when an administrator explicitly configures one.
              </p>
            </Card>
          </div>
        </div>
      )}

      {!loading && resumes.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No master resume"
            description="Upload a synthetic or personal resume you consent to process. The parser extracts sections for review; it never invents experience."
          />
        </div>
      ) : null}
    </AppShell>
  );
}

async function downloadResume(id: number, title: string, fileType: string) {
  const { getToken, apiBase } = await import("@/lib/api");
  const token = getToken();
  const response = await fetch(`${apiBase()}/api/v1/resumes/${id}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError(response.status, "Download failed");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${title}.${fileType}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

// Resume Studio — upload, parse, and edit resume sections for job tailoring.
"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, Upload, X, Trash2, Plus, Edit3, ChevronRight } from "lucide-react";

interface ParsedSection {
  field: string;
  label: string;
  content: string;
  editable: boolean;
}

export default function ResumeStudioPage() {
  const [sections, setSections] = useState<ParsedSection[]>([
    { field: "full_name", label: "Full Name", content: "", editable: true },
    { field: "email", label: "Email", content: "", editable: true },
    { field: "phone", label: "Phone", content: "", editable: true },
    { field: "headline", label: "Headline", content: "", editable: true },
    { field: "summary", label: "Professional Summary", content: "", editable: true },
    { field: "skills", label: "Skills", content: "", editable: true },
    { field: "experience", label: "Experience", content: "", editable: true },
    { field: "education", label: "Education", content: "", editable: true },
    { field: "certifications", label: "Certifications", content: "", editable: true },
  ]);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadMessage(
      `"${file.name}" was selected but not uploaded. The authenticated backend upload integration is not connected yet.`
    );
    e.target.value = "";
  };

  const updateSection = (field: string, value: string) => {
    setSections(prev => prev.map(s => s.field === field ? { ...s, content: value } : s));
  };

  const deleteSection = (field: string) => {
    setSections(prev => prev.filter(s => s.field !== field));
  };

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <div className="p-3 bg-indigo-100 rounded-lg">
          <FileText className="h-6 w-6 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Resume Studio</h1>
          <p className="text-sm text-slate-500">Edit a local resume draft. Authenticated upload, AI tailoring, and account persistence are not connected to this page yet.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload panel */}
        <div className="border border-slate-200 rounded-xl p-4">
          <h2 className="text-lg font-semibold text-slate-900 mb-3">1. Select Resume File (not uploaded)</h2>
          <p className="text-sm text-slate-500 mb-3">
            The backend parser supports PDF, DOCX and TXT. This page is not yet connected to the authenticated upload API; selected files are not sent or stored.
          </p>
          <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
            <div className="flex flex-col items-center justify-center pt-5 pb-6">
              <Upload className="h-6 w-6 text-slate-400 mb-2" />
              <p className="text-sm text-slate-500">
                <span className="font-semibold">Select a file</span> (not uploaded)
              </p>
              <p className="text-xs text-slate-400">PDF, DOCX, or TXT · selection only; no file is sent</p>
            </div>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          {uploadMessage && <p role="status" className="mt-3 text-sm text-amber-700">{uploadMessage}</p>}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setSections(prev => prev.map(section => ({ ...section, content: "" })))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-md hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" /> Clear draft
            </button>
            <button
              type="button"
              disabled
              title="Resume templates are not implemented yet"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-400 bg-white border border-slate-200 rounded-md cursor-not-allowed"
            >
              Templates (coming soon)
            </button>
          </div>
        </div>

        {/* Section editor */}
        <div className="border border-slate-200 rounded-xl p-4">
          <h2 className="text-lg font-semibold text-slate-900 mb-3">2. Edit Profile Sections</h2>
          <p className="text-sm text-slate-500 mb-3">
            These are local draft fields only. Changes are not saved to your account or used in applications yet.
          </p>
          <div className="space-y-3">
            {sections.map((sec) => (
              <div key={sec.field} className="border border-slate-100 rounded-lg p-3 hover:bg-slate-50">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <label className="text-sm font-medium text-slate-700">{sec.label}</label>
                    {sec.editable ? (
                      <textarea
                        value={sec.content}
                        onChange={(e) => updateSection(sec.field, e.target.value)}
                        className="mt-1 w-full px-2 py-1 text-sm border border-slate-200 rounded resize-y"
                        rows={4}
                      />
                    ) : (
                      <p className="mt-1 text-sm text-slate-600">{sec.content}</p>
                    )}
                  </div>
                  <button
                    onClick={() => deleteSection(sec.field)}
                    disabled={!sec.editable}
                    className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {sec.editable && (
                  <div className="mt-1 flex gap-1">
                    <button
                      onClick={() => deleteSection(sec.field)}
                      className="text-xs text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                    <button
                      onClick={() => setSections(prev => prev.filter(s => s.field !== sec.field))}
                      className="text-xs text-slate-400 hover:text-red-600"
                    >
                      Remove field
                    </button>
                  </div>
                )}
              </div>
            ))}
            <button
              onClick={() => setSections(prev => [...prev, { field: "additional", label: "Additional Section", content: "", editable: true }])}
              className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              <Plus className="h-3 w-3" /> Add section
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-between">
        <Link
          href="/"
          className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
        >
          <span className="flex items-center gap-1"><Edit3 className="h-3.5 w-3.5" /> Back to Dashboard</span>
        </Link>
        <Link
          href="/"
          className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
        >
          <span className="flex items-center gap-1">Done <ChevronRight className="h-3.5 w-3.5" /></span>
        </Link>
      </div>
    </div>
  );
}

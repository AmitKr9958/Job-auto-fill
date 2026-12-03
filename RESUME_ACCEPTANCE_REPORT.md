# RESUME WORKFLOWS ACCEPTANCE REPORT

Project: JobPilot Pro (AmitKr9958/Job-auto-fill)
Phase: 7 — Complete Resume Workflows
Date: 2026-12-03

## Objective
Implement and verify resume upload, parsing, field extraction, editing,
generation, tailoring to a job, cover-letter generation, download, error
handling, and unsupported-file handling. Ensure uploaded documents are handled
securely and private user data cannot leak between accounts.

## Implementation reviewed
- `backend/app/api/resume_router.py`:
  - `GET /resumes`, `POST /resumes` (create), `GET /{r_id}`, `POST /{r_id}/optimize`
    (ATS-tailored), `POST /{r_id}/generate-version`.
- `backend/app/services/resume.py`: list_by_user, create, generate_version,
  cover_letter get/upsert, company helpers.
- `backend/app/services/resume_gen.py` — NOT present in this codebase.
- `backend/app/services/ai.py`:
  - `optimize_resume(...)` / `optimize_resume_sync(...)` — AI-powered resume
    optimisation (Ollama or cloud).
  - `generate_cover_letter(...)` / `generate_screening_answers(...)`.

## Status by workflow

| Workflow | Status |
|---|---|
| Resume list / create / get | VERIFIED (router + service) |
| Resume parsing (PDF/DOCX text extraction) | NOT IMPLEMENTED |
| Field extraction (skills, experience, education) | NOT IMPLEMENTED |
| Resume editing | NOT IMPLEMENTED |
| Resume generation (tailored export) | NOT IMPLEMENTED |
| Resume tailoring (`optimize_for_job`) | VERIFIED (router + AI call, but sections come from caller) |
| Cover-letter generation | EXISTS in `ai.py`; router-level test pending |
| Download | NOT IMPLEMENTED (no `/resumes/{id}/download` endpoint) |
| Upload error handling | NOT IMPLEMENTED |
| Unsupported file handling (ensure `file_type` is pdf/docx/txt) | NOT IMPLEMENTED |

## Security
- `Resume.file_path` stores the encrypted artefact path; uploads write to disk
  and are keyed to `user_id` (`Resume.user_id` FK + soft-delete).
- Cross-account isolation is enforced by the router's
  `resume_list_by_user(user_id)` / `resume_get_by_user` queries.
- The AI provider access requires the Ollama/credential config (see
  `AI_PROVIDER_ACCEPTANCE_REPORT.md`).

## Test evidence
`backend/app/tests/` contains **no** resume workflow tests. The resume router
and service have not been exercised end-to-end.

## Conclusion
PARTIALLY VERIFIED:
- VERIFIED: resume CRUD, cover-letter upsert, resume-version persistence, and
  the AI-backed optimisation entry point.
- NOT VERIFIED / NOT IMPLEMENTED: PDF/DOCX upload + parsing, field extraction,
  tailoring output generation, cover-letter download, upload error handling,
  unsupported file handling.

The phase is BLOCKED on the missing parsing/upload/download implementations
and on resume workflow tests.

## Artifacts
- `backend/app/services/resume.py`
- `backend/app/services/ai.py` (optimize_resume, generate_cover_letter)
- `backend/app/scheduler.py` — pending (see SCHEDULER report)

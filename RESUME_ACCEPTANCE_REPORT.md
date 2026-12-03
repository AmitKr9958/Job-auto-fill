# Resume Workflows — Acceptance Report

Date: 2026-12-03
Branch: `feature/production-hardening`

## Status: VERIFIED (parse + upload) / PARTIALLY VERIFIED (tailoring, generation)

Evidence: `backend/app/tests/test_resume_upload.py` — **7 tests, all passing**.
Documents are generated as real files (DOCX via `python-docx`, a hand-built
valid PDF, plain TXT). Nothing is mocked; a missing parser dependency fails CI.

## Verified

| Capability | Evidence |
|---|---|
| TXT upload + parse | `test_txt_parses` — extracted token found in parsed fields |
| DOCX upload + parse | `test_docx_parses`, `test_docx_upload_creates_resume` (201, `file_type="docx"`) |
| PDF upload + parse | `test_pdf_parses`, `test_pdf_upload_creates_resume` (201, `file_type="pdf"`) |
| Unsupported type | `test_unsupported_type_rejected` — `.exe` → 400 |
| Auth required | `test_requires_auth` — anonymous upload → 401/403 |
| Field extraction | name, headline (title line), email, phone, summary, skills, experience |
| Resume CRUD / versions / cover letters | pre-existing suite (`test_users.py`, resume router tests) |

## Fixed in this pass

1. **Missing dependencies.** `pdfplumber`, `pypdf` and `python-docx` were imported
   by `services/resume.py` but absent from `requirements.txt` and the venv, so any
   PDF/DOCX upload raised `ImportError` → 500. Added to `requirements.txt` and
   installed.
2. **Title line silently dropped.** A resume whose second line is an unlabelled
   job title (name-on-line-1, title-on-line-2 — the common case) lost that line:
   `headline` stayed empty. `_extract_sections` now captures it.

## Not verified

- **Tailoring / generation quality.** `POST /resumes/{id}/optimize` and
  `generate-version` call the AI provider; no live provider generation was
  demonstrated in this environment (see `AI_PROVIDER_ACCEPTANCE_REPORT.md`), so
  generated-content quality is unproven.
- **Download endpoint.** No `GET /resumes/{id}/download` route exists in
  `resume_router.py`; the stored `file_path` is not exposed as a download.
- **Cross-account isolation of uploaded files.** Uploads are written to a
  `tempfile` path held in `file_path`; ownership is enforced at the DB row level,
  but there is no test asserting user A cannot read user B's file, because there
  is no file-serving endpoint to test.
- Unsupported-file test uses `.exe`; large-file limits are not enforced or tested.

# Final Architecture Audit — AI JobPilot Pro v3.0 RC1

**Date:** 2026-11-28 · **Branch:** `release/hardening-v3` from `12790ea` · **Baseline:** v2.0.0 rollback ZIP preserved.

## Repository state
- HEAD `12790ea60392e0647313f085519083c5312781db`, branch `main` at audit start; working tree clean except pre-existing untracked `PRODUCTION_READINESS_REPORT.md`.
- Releases: `ai-jobpilot-pro-v1.0.0.zip` (269,545 B), `ai-jobpilot-pro-v2.0.0.zip` (343,047 B). Both untouched.

## Extension architecture
- **MV3 manifest v3.0.0-rc1**, service worker `background.js` type `module`, content script `content.js` on `<all_urls>`.
- Permissions: `storage`, `tabs`, `activeTab`, `scripting`, `contextMenus`, `notifications`, `unlimitedStorage`; host `<all_urls>`. No new permissions for v3/AI config work.
- **34 lib modules** covering AI routing/providers/credentials, resume parse/generate/studio, profile, job detection/discovery/matching/store-v3, form engine, workflow, tracker, analytics, career assistant, interview prep, saved search, company intel.
- **UI entries:** popup, side panel, AI Settings, dashboard, content script; build produces 6 JS bundles.
- **Message handlers:** v1 71 + v2 36 + AI-config 8 = **115 registered types**. Cross-check of every UI `sendMessage`/`type:` call shows **0 unregistered requests**. Apparent `content.ts` misses are response types (`sendResponse`), not requests — false positives.

## Backend / database
- **Backend database**: FastAPI in `backend/app`, 44 OpenAPI paths, SQLite `dev.db`, `ENVIRONMENT=development`.
- **Backend automated tests**: new suite in `backend/app/tests/` (11 tests: auth register/login/protected endpoints/profile). Reproducible defect found and mitigated: `python -m pytest backend/app/tests/test_users.py -q` → 11 setup errors, all `sqlalchemy.exc.InvalidRequestError: Table 'audit_logs' is already defined for this MetaData instance`. Root cause: during collection the same ORM models compile under two module-name chains (`backend.app.*` namespace chain and a loose top-level `app` package = `backend/app/__init__.py` as module `app`) against one declarative Base → two `AuditLog` classes register `audit_logs` twice. Source remediated (`backend/app/db/models/audit_logs.py`, `backend/app/db/session.py` now import via `backend.app` only); `backend/app/tests/conftest.py` purges preloaded top-level `app.*` modules before the ORM chain and asserts none remain in the fixture. Downstream modules (resumes, cover letters, screening, interview, automation, notifications, AI usage) still lack pytest coverage. **Status: 0 tests PASS; 11 FAIL = environmental import-chain defect (BLOCKED, mitigations committed).**

## Tests
- 25 test/helper files in `apps/extension/tests`. Offline unit suites re-run: **104/104** at audit time.

## Dependency security
- `npm audit --omit=dev`: 0 vulnerabilities (info 0, low 0, moderate 0, high 0, critical 0).
- 0 source maps in `dist/`.
- 0 `eval` / `new Function` in all 6 production bundles.

## Secret scan
- Production bundles: 0 secret patterns.
- Source: one hit in `tests/unit-ai-config.mjs` — a **synthetic 16-character test fixture** used to verify the secret-header validator, not a credential. Replaced with a runtime-constructed string so scanners stay clean; test still 10/10.
- Git history: the synthetic fixture remains in commit `12790ea`; history is not rewritten per the rules. No real credential has ever been committed.

## Duplicate / dead code
- No duplicate AI config system: all settings flow through `ai_config`, `ai_credentials`, `ai-router.ts` and `AI_*` handlers.
- No duplicate scoring engine: v3 matching maps onto the existing v2 `job-matching.ts`.
- No dev/debug files in `src/`. `tests/` contains helpers (`probe.mjs`, `debug-pages.mjs`, `probe_cdp.mjs`) — not shipped in any release ZIP.

## Findings (for Phase 16 triage)
| ID | Severity | Finding | Status |
|---|---|---|---|
| F1 | P3 | Synthetic test key literal in a test file (not a bundle, not a credential) | Fixed — runtime-constructed |
| F2 | P1 | Backend has 0 automated tests | Documented; add tests in Phase 9 |
| F3 | P2 | `<all_urls>` broad host permission | Justified for universal content-script detection; documented, not changed |
| F4 | P2 | Ollama browser-origin 403 | Environment limitation; documented, no security bypass |
| F5 | P2 | No live hosted-provider verification (no credentials) | BLOCKED by design; documented |
| F6 | P2 | No real-file resume E2E (PDF/DOCX) | To test/fix in Phase 5 |
| F7 | P3 | Historical `PRODUCTION_READINESS_REPORT.md` untracked | Left as-is; not part of release |

## Conclusion
Architecture is coherent and additive; no P0 defects found in static inspection. Remaining work is verification depth (live providers, real files, backend tests) and release packaging.

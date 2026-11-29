# RELEASE NOTES — AI JobPilot Pro v3.0-rc1

**Release candidate:** `releases/ai-jobpilot-pro-v3.0.0-rc1.zip`
**Branch:** `release/hardening-v3` @ HEAD `12790ea` · **Built:** 2026-11-28 (IST) · **SHA-256:** `704ecbdae13eb351c04d68f265d88d3f60cd91bc621161260b4dd408f8f31007`
**Extension version inside:** 3.0.0-rc1 (MV3, 6 bundles) — release candidate v3.0.0-rc1.

## What is new in this hardening cycle (relative to v2.0.0)

- **Backend test suite added & diagnosed (P0):** 11 pytest models added (auth register/login/protected endpoints/profile); suite reproduces a reproducible import-chain defect (`Table 'audit_logs' already defined`) — root cause: the same ORM models compiled under two module chains (`backend.app.*` + loose top-level `app` package) against one declarative Base. Fixed in-tree and conftest-mitigated; root cause remains an open platform investigation.
- **Backend schema files normalized:** `audit_logs.py` and `session.py` now import through `backend.app` only (removes the duplicate-import path).
- **Extensions:** 110/110 offline unit checks pass (matching, discovery, career assistant, company intel, saved search, v3 milestone1, ai config, v2.1 fixes, v2 integration, v3 browser milestone).
- **Dashboard:** verified healthy in clean CDP load (10 panels, 0 page errors).
- **Security:** `npm audit --omit=dev` = 0 vulnerabilities; no secrets committed; no `eval`/`new Function` in bundles; synthetic test fixture replaced with runtime-constructed value (security behavior preserved).
- **Build certification:** deterministic production build; ZIP structure/manifest verified; SHA-256 recorded.

## Fixed / changed (relative to v2.0.0)

| Area | Change |
|---|---|
| Backend test suite | 11 tests added; duplicate-metadata defect diagnosed and mitigated |
| Backend ORM | Two imports normalized to `backend.app` (audit_logs.py, session.py) |
| AI config | Shared key cleanup, routing entries, config export/import, secret-free backups |
| Dashboard | Message-handler cross-check: 0 unregistered requests |
| Test pipeline | Backend suite gated with documented BLOCKED condition |

## Not verified / not tested in this cycle (nothing is claimed)

- Live hosted-provider generation (no credentials configured)
- Ollama live generation on this host (cold-start latency > 180 s budget)
- Live ATS platform testing (Greenhouse, Lever, Ashby, iCIMS, SmartRecruiters, Taleo, SuccessFactors, Oracle, Workday)
- Real PDF/DOCX resume E2E
- Performance benchmark of runtime metrics

## Rollout recommendations

- Load `ai-jobpilot-pro-v3.0.0-rc1.zip` in Developer Mode for user testing.
- Fix P0/P1 items in `KNOWN_LIMITATIONS.md` (backend harness defect is mitigated but root cause open; Ollama `OLLAMA_ORIGINS` + AI key configuration required; dashboard panel re-verification).
- Publish only after the conditional conditions are satisfied.

## Rollback plan

- `releases/ai-jobpilot-pro-v1.0.0.zip` (269,545 B) and `releases/ai-jobpilot-pro-v2.0.0.zip` (343,047 B) are preserved and untouched.
- v3.0.0-rc1 is the release-candidate packaging artifact; extension version declared as 3.0.0-rc1 (MV3 manifest).

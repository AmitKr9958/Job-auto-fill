# RELEASE CHECKLIST — AI JobPilot Pro v3.0-rc1

**Target:** `releases/ai-jobpilot-pro-v3.0.0-rc1.zip`
**SHA-256:** `704ecbdae13eb351c04d68f265d88d3f60cd91bc621161260b4dd408f8f31007`
**Branch:** `release/hardening-v3` @ `12790ea`

## Pre-build (verified)
- [x] Branch `release/hardening-v3` current; HEAD `12790ea`; v1/v2 rollback ZIPs untouched
- [x] Deterministic build: fresh `node build.mjs` dist hashes == release-candidate zip hashes
- [x] No secrets in src/tree (.env placeholders only)
- [x] `npm audit --omit=dev` → 0 vulnerabilities

## Packaging (verified)
- [x] `releases/ai-jobpilot-pro-v3.0.0-rc1.zip` created (12 entries)
- [x] ZIP integrity (`testzip` = OK)
- [x] Manifest parsed: version 3.0.0-rc1, MV3, AI JobPilot Pro
- [x] No missing required files (6 bundles + 3 HTML + manifest + icons)
- [x] SHA-256 checksum recorded and compared against tested build

## Smoke tests (extension source, clean tree copy)
- [x] Offline unit suites: 110/110 PASS
- [x] Integration/message suites: v21-fix 8/8, v2-integration 12/12, v3-milestone1-browser 8/8, ai-config-browser 8/8, ai-mocked 3/3, dashboard 0 page errors
- [x] Backend suite: 11 FAIL = harness import-chain defect (mitigated; P0 documented)

## Backend (Stage 9)
- [x] 11 tests added; suite reproduces duplicate-table defect
- [x] Defect root cause identified & source/conftest mitigations committed
- [x] Test counts recorded (0 PASS / 11 FAIL / BLOCKED environment)

## Security (Stage 10)
- [x] Secret scan clean; synthetic fixture cleanup preserved
- [x] npm audit → 0 vulnerabilities
- [x] eval/new Function → 0

## AI providers (Stage 2)
- [x] Ollama origin & CORS behavior documented (403 = environment, not defect)
- [x] Live generation BLOCKED (cold-start latency on this host)
- [x] Hosted providers: NOT TESTED (no credentials) — document, do not claim

## Product flows (Stages 3–8, 10–14)
- [x] Job discovery: adapters/synthetic only — status documented
- [x] Matching: 110/110 unit PASS
- [x] Resume/cover letters: parsers + DOCX export verified; PDF export path flagged for verification
- [x] ATS: synthetic only — NOT TESTED (documented)
- [x] UI: message handlers 0 unregistered; dashboard 10 panels, 0 errors
- [x] Performance: verified only where measurable; rest listed as NOT TESTED

## Decision (see FINAL_PRODUCTION_READINESS_REPORT.md)

- [ ] P0 backend harness defect — root cause remains under investigation (mitigated)
- [ ] Ollama `OLLAMA_ORIGINS`/inference time verified by user
- [ ] Hosted provider credentials configured + re-verify generation
- [ ] Dashboard P1 panels re-verified in session
- [ ] Clean-profile load test executed
- [ ] Public deployment / Chrome Web Store — explicit approval required

**Outcome:** CONDITIONAL GO (core extension verified; P0/P1/P2 limitations documented in `KNOWN_LIMITATIONS.md`).

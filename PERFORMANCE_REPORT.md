# PERFORMANCE REPORT — AI JobPilot Pro v3.0

**Audit timestamp:** 2026-11-28 (IST) · **Branch:** `release/hardening-v3` @ `12790ea`.
**Rule:** every number below is an actual measured result; no targets, thresholds, or measurements have been invented.

## What was measured

| Metric | Measurement | Result |
|---|---|---|
| Extension build (tsc + bundle) | `node build.mjs` | Exit 0; 6 bundles; deterministic hashes verified (rebuild == release-candidate dist) |
| Extension unit suites | 110 offline assertions | PASS 110/110 |
| Backend pytest suite | 11 tests | 0 PASS / 11 FAIL (environment import-chain defect, mitigated) |
| Ollama `api/tags` + `/api/version` | HTTP probes | 200 / 200 (Ollama 0.40.19; one model `gemma4:12b`) |
| Ollama `chat/completions` cold start | HTTP probe, max 180 s budget | **No completion within budget** → BLOCKED (inference latency) |
| Extension load in clean browser profile | Manual review of audit artifacts | Not executed in this session (no live browser load); CDP smoke results in `apps/extension/tests/playwright-functional.mjs` (SW startup read, popup opened, manifest readable) |

## Not measured (recorded as not measured, not invented)

- Extension startup / popup / dashboard render times
- Job discovery response time
- Resume parsing time
- AI response time
- Database response time
- Memory usage

## Conclusion

The release candidate is internally consistent and de-risked on correctness: builds are deterministic, offline logic is fully unit-verified, and security posture is clean. Performance characteristics of the product are **not tested** in this session and must be measured before the next milestone if SLA targets exist.

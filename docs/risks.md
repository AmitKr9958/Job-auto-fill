# AI JobPilot Pro — Risks & External Service Dependencies

## External Service Dependencies

| Service | Use | Risk | Mitigation |
|---|---|---|---|
| **Naukri / Foundit** | Job ingestion | Official API may be restricted; heavy scraping risks rate-limiting | Prefer official/partner feeds; fall back to permitted public pages; strict rate limits; user consent |
| **LinkedIn** | Jobs + profile import | Requires auth/2FA; Terms forbid automation → may block | Off by default; only user-authorized scrapes; respect `robots.txt`/`rate limits`; fallback to user-provided data |
| **Indeed / Glassdoor** | Jobs | Aggressive bot protection, CAPTCHAs | Respect terms; pause on CAPTCHA → human review; metadata hints + Google hints for discovery |
| **Greenhouse / Lever / Workday / SmartRecruiters / Ashby / iCIMS / Taleo** | ATS form adapters | Varies by tenant; JS-heavy SPA forms | Site-specific adapters + generic fallback; Playwright-based fill; idempotent; verify result |
| **AI LLM provider** (Ollama/OpenRouter/OpenAI-compatible) | Match, resume, cover letter, screening answers | API downtime, rate limits, cost spike | Provider-agnostic; fallback models; prompt caching; token limits + cost caps; queued fallback |
| **Redis** | Queue + cache + sessions | Single point of failure | Managed Redis in prod; local dev can run Redis in compose |
| **Object storage** (S3-compatible) | Resume/docs storage | Cost, egress | Encrypted at rest; presigned URLs; lifecycle rules |
| **Email / Telegram** | Notifications | Requires bot tokens | User-provided tokens only; stored encrypted; configurable |
| **Chrome Web Store** | Extension distribution | Review time, policy | Packaged version; auto-apply blocked by policy anyway |

## Project Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **Job sites block automation** (CAPTCHA, bot detection, 2FA) | High | Paused on CAPTCHA/auth; human review; off by default; only official/partner feeds + permitted scraping |
| **AI hallucinations on candidate data** | High | Never invent experience/qualifications/salary/dates; verified-by-query; explicit PII warnings; human review before submission |
| **ATS form detection breaks** (JS-heavy SPAs, shadow DOM, mutations) | Medium-high | Playwright fill + verification + retry; adapter per platform + generic fallback; MutationObserver; idempotency |
| **Duplicate applications / re-applying to same job** | Medium | Canonical URL + fingerprint dedup in `jobs` + `applications`; soft delete + re-apply audit |
| **Secrets committed to repo** | High | Pre-commit hooks + CI secret scan + `.gitignore` rules; backend-only storage |
| **Auto-apply approval bypass** | High | Approval policy enforced server-side; submissions require `SUBMISSION_AUTHORIZED` state; audit trail |
| **Volume spikes** (scheduler firing thousands of jobs) | Medium | Per-session limits, daily caps, cooldown, domain rate limits, queue backpressure |
| **Key Python/PyPI dependency supply chain** | Medium | Lockfile + dependency-pin; vulnerability scanning in CI |
| **Performance at scale** (resumes + AI + DB) | Medium | Async FastAPI, Redis cache, async job queue, connection pooling, read replicas for analytics |

## Compliance & Privacy

- **Consent**: job discovery requires user consent; source-specific terms respected.
- **Data minimization**: send only needed fields to AI; never full page content; no passwords/OTPs.
- **Right to delete / export**: account deletion + data export endpoints.
- **DPIA** documented in `docs/`; ISO 27001 mappings.

---

## Risk Priority Matrix (full)

- **Critical (fix immediately)**: secrets in repo; auto-apply bypass; hallucinated PII; blocked access to required user flow.
- **High (fix this sprint)**: CAPTCHA pause 작동하지 않음; missing dedup; missing verification.
- **Medium (fix this milestone)**: rate-limit gaps; cost spikes; adapter breakage.
- **Low (track in backlog)**: minor UI polish; non-critical scheduler drift.

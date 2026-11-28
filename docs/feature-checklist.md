# AI JobPilot Pro — Feature-Wise Development Checklist

Every feature is complete only when its backend, database integration, error handling, and tests all work.

---

## F1. User Account & Onboarding
- [ ] Register/Login (email+password, bcrypt), JWT access+refresh
- [ ] Forgot password / email reset flow
- [ ] Account deletion (soft delete + export + wipe)
- [ ] Profile: name, email, phone, location, linkedin, portfolio
- [ ] Preferences: job titles, locations, salary range, remote, skill focus
- [ ] Notification preferences (Chrome/email/Telegram)

## F2. Resume Studio
- [ ] Upload PDF/DOCX/TXT resume
- [ ] Parse to structured: name, contact, summary, experience, education, skills, certifications
- [ ] Master resume (source of truth) vs. job-specific versions
- [ ] Resume editor (section edit, add/remove, reorder)
- [ ] ATS optimization report (keyword coverage, formatting score)
- [ ] Generate tailored versions per job family (Power BI Lead, BI Manager, Fabric, Analytics)
- [ ] Export DOCX + PDF (encrypted at rest, readable output)
- [ ] Version history + rollback
- [ ] Never-invent guard: AI rewrites only; user approves before save

## F3. Job Discovery
- [ ] Multi-source search: Naukri, LinkedIn, Indeed, Foundit, Glassdoor, Wellfound, Instahyre, Cutshort
- [ ] Company career portals + Greenhouse / Lever / Workday / SmartRecruiters / Ashby
- [ ] Filters: title, company, location, remote/hybrid/on-site, experience, salary, skills, tech, employment type, posting date, company size, seniority
- [ ] Dedup: canonical URL + fingerprint
- [ ] Job freshness (first-seen / last-verified timestamps)
- [ ] Company research: hiring, active career pages, salary indicators, ATS platform
- [ ] Job search history log

## F4. Matching Engine
- [ ] Explainable 0–100 score
- [ ] Factors: skills 25%, experience 20%, responsibilities 15%, designation 10%, industry 10%, location 5%, compensation 10%, growth 5% (user-customizable)
- [ ] Breakdown UI: skills matched/missing, experience, location, salary, freshness, difficulty
- [ ] Recommendation with rationale
- [ ] User-customizable weights
- [ ] No auto-reject on missing optional skills

## F5. Cover Letter Generator
- [ ] Personalize from profile + JD + company + achievements
- [ ] Styles: professional, concise, executive, technical, leadership
- [ ] Edit, save, download
- [ ] No generic/repetitive letters

## F6. Chrome Extension Autofill
- [ ] Popup + side panel
- [ ] Job detection on supported job pages
- [ ] Form detection (multi-step, dynamic, React/Angular/Vue, shadow DOM)
- [ ] Field mapping (labels, names, placeholders, ARIA, nearby text, DOM, type, select options, AI semantic)
- [ ] AI screening-question assistant
- [ ] Resume upload automation + verify success
- [ ] Autofill modes: manual / assisted (AI fills, requests review) / approved automation
- [ ] Review-ready preview of filled form
- [ ] Submit only with explicit user authorization
- [ ] No CAPTCHA/bot-detection bypass

## F7. Application Automation
- [ ] State machine (DISCOVERED → CONFIRMED; + FAILED, REQUIRES_MANUAL_ACTION, DUPLICATE, EXPIRED, CLOSED, CAPTCHA_REQUIRED, LOGIN_REQUIRED, UNKNOWN)
- [ ] Multi-step handling + validation
- [ ] Idempotency keys
- [ ] Submission verification (confirmation detection + ref capture)
- [ ] Recovery (checkpoint, retry, resume when browser available)
- [ ] Tracking → `applications` + `application_events`

## F8. Application Tracker & CRM
- [ ] Fields: job, company, location, salary, URL, source, JD, match score, applied resume, cover letter, applied date, status, ref, recruiter, interview dates, notes, follow-up
- [ ] Views: all, not applied, in progress, applied, under review, recruiter contacted, interview scheduled, technical, final, offer, rejected, withdrawn
- [ ] Kanban + table views
- [ ] Manual status updates via verified integrations

## F9. Interview Preparation
- [ ] Generate technical/HR/behavioral/leadership/scenario/SQL/Power BI/DAX/Fabric questions
- [ ] Suggested answers from candidate's experience (STAR)
- [ ] Mock interview mode + answer evaluation (accuracy, communication)
- [ ] Company research + checklist

## F10. AI Career Agent & Copilot
- [ ] Natural-language commands: "Find Power BI Lead in Gurgaon last 3 days >15 LPA"
- [ ] Continuous evaluation of opportunities
- [ ] "Show me applications with no response"
- [ ] Save & reuse screening answers

## F11. Notifications
- [ ] Chrome, in-app, email, Telegram bot
- [ ] Events: new job, high match, resume generated, autofill ready, requires approval, submitted, failed, interview scheduled, follow-up due, daily summary, automation stopped
- [ ] Per-event preferences

## F12. Analytics & Career Intelligence
- [ ] Job titles → interviews; company response rates; resume performance; source performance; drop-off stages
- [ ] Application completion rate; apply→interview; interview→offer
- [ ] Salary range trends in relevant vacancies
- [ ] Do not treat unconfirmed outcomes as success

## F13. Administration
- [ ] Users, active, jobs indexed, jobs today, applications processed
- [ ] AI requests, usage, costs, provider health
- [ ] Background task status, queue monitor, failed tasks
- [ ] DB health, storage, system logs
- [ ] Subscription management, user management, feature flags
- [ ] RBAC: only authorized admins

## F14. Security & Privacy
- [ ] Secure auth, OAuth where appropriate, session management
- [ ] RBAC, encrypted credentials, HTTPS, secure endpoints
- [ ] CSRF protection, input validation, SQL/XSS protection
- [ ] Rate limiting, audit logging
- [ ] Secure file upload validation, file access authorization
- [ ] Data isolation between users, secrets management
- [ ] Account deletion, data export, consent management
- [ ] Minimum Chrome extension permissions

## F15. Operations & Ops
- [ ] Structured logging, error classification
- [ ] Retry with exponential backoff, idempotency, checkpoints
- [ ] Task checkpoints + recovery
- [ ] Admin monitoring: logs, error tracking, uptime, background task monitoring
- [ ] Docker compose; CI/CD; backups; recovery

---

## Cross-Functional Acceptance (end-to-end)
- [ ] Register → upload resume → discover jobs → review match → tailor resume → generate cover letter → autofill application → review → authorize → submit → verify → record in tracker
- [ ] Automated tests: backend unit+integration, extension functional, E2E with Playwright
- [ ] No unresolved critical/high security vulnerabilities
- [ ] Production build deployed (docker compose + Vercel + Chrome Web Store ready)

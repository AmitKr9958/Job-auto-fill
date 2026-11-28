# AI JobPilot Pro — User Guide

## Welcome

AI JobPilot Pro helps you find, evaluate, tailor, and apply for jobs — with a human-in-the-loop approval policy. **Auto-apply is OFF by default.** The agent pauses on CAPTCHAs, auth walls, and requires your review before any submission.

---

## 1. Getting Started

1. **Register / login** at the web dashboard.
2. **Upload your resume** (PDF, DOCX, TXT) — this becomes your **master resume**.
3. **Set job preferences** (titles, locations, salary, remote, skills).
4. **Discover jobs** and review match scores.
5. **Tailor a resume** for a job and generate a cover letter.
6. **Use the Chrome extension** to autofill a job application (or mark manually).

---

## 2. Dashboard Tour

### Overview (home)
- **Total jobs discovered** · **Matching jobs** · **High-match opportunities**
- **Applications prepared / submitted** · **Interviews** · **Offers**
- **Application conversion rate**

Charts: Applications over time, jobs by source, applications by company/title, match score distribution, application status distribution, interview conversion funnel.

### Find Jobs
- Multi-source job search (Naukri, LinkedIn, Indeed, Foundit, Glassdoor, Wellfound, Instahyre, Cutshort, company portals, GHG, Lever, Workday, SmartRecruiters, Ashby).
- Advanced filters: title, company, location, remote/hybrid/on-site, experience, salary, skills, tech stack, employment type, posting date, company size, seniority.
- Filters are optional and configurable.

### Recommended Jobs
- High-match jobs (score ≥ your threshold), freshest first.
- Each card: title, company, location, salary, experience, posting date, source, match %, skills match, preview.
- Actions: view job, save, tailor resume, generate cover letter, autofill (with approval), exclude.

### Resume Studio
- Upload / manage master resume.
- Versions, job-specific tailoring, ATS report, DOCX/PDF export.

### Application Tracker
- All applications in Kanban + table views.
- Status: applied, under review, recruiter contacted, interview scheduled, etc.
- Manual status updates + follow-up dates.

### Automation Center
- Schedule discovery, set daily/session limits, cooldown, domain rate limits.
- Monitor + pause/resume/stop automation; browser jobs resume when available.

### AI Career Assistant
- Natural-language commands (e.g., "Find Power BI Lead jobs in Gurgaon last 3 days >15 LPA").
- Continuous opportunity evaluation.

### Interview Preparation
- Technical/HR/behavioral/leadership/Fabric/Power BI questions + suggested answers (STAR).
- Mock interview mode + answer evaluation.

### Settings
- Profile, preferences, notification prefs (Chrome/email/Telegram), subscription/usage, account settings.

---

## 3. The Application Workflow (your safety net)

1. You click **Autofill** on a job in the extension.
2. The extension detects the form, maps fields, and helps fill screening answers.
3. You **review the completed application** before any submission.
4. You **explicitly authorize** the submission (or set an approval policy).
5. Submission is recorded, verified, and synced to the dashboard.
6. If verification is uncertain, the status stays **UNKNOWN** and you confirm manually.

**Never** does the platform submit without your explicit authorization for that submission.

---

## 4. Notifications

Configure per event (new matching job, high match, resume generated, autofill ready, approval needed, submitted, failed, interview scheduled, follow-up due, daily summary, automation stopped). Channels: Chrome, email, Telegram bot (via authorized bot integration).

---

## 5. Privacy & Data

- **No secrets in the extension** — all provider credentials stored on the backend.
- Profile data is encrypted at rest; you can delete/export your data.
- The AI only re-wording and keyword injection — it is instructed never to fabricate experience, qualifications, salary history, or dates.

---

## 6. Support

- `docs/` in the repo: deployment, installation, user, extension guides.
- Admin dashboard: usage, costs, queue, errors.
- Contact: your configured support channel.

---

> **Remember:** the platform is a tool. You remain in control. Approve every submission.

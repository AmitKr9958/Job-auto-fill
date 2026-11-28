# AI JobPilot Pro — Implementation Audit & Upgrade Plan

## Existing Implementation Summary

The project already has a substantial, working Manifest V3 Chrome Extension with:

### ✅ Already Implemented
| Feature | Files | Status |
|---------|-------|--------|
| **Multi-provider AI Architecture** | `providers.ts`, `ai-router.ts` | 14 providers registered (OpenAI, Anthropic, Gemini, OpenRouter, DeepSeek, Groq, Together, Fireworks, Mistral, xAI, Ollama, LM Studio, local, custom) |
| **AI Model Router** | `ai-router.ts` | Task-specific models, 3 routing modes (fast/balanced/quality/manual), fallback, usage tracking |
| **Credential Management** | `credentials.ts` | AES-GCM encryption in IndexedDB, honest disclosure of limitations |
| **Universal Form Engine** | `form-engine.ts` | Shadow DOM + same-origin iframe scanning, stable field IDs, framework-compatible writes |
| **Field Classification** | `field-classifier.ts` | Weighted deterministic signals (9 priority levels), AI fallback for ambiguous fields |
| **Form Field Detection** | `form-fields.ts` | Semantic mapping, profile-to-field mapping |
| **ATS Adapter Framework** | `ats-adapters.ts` | 17 ATS adapters (Greenhouse, Lever, Workday, iCIMS, SmartRecruiters, Ashby, Taleo, Oracle, SuccessFactors, Jobvite, BambooHR, JazzHR, Recruitee, Breezy, Workable, ADP, UKG) |
| **Page Detection** | `page-detector.ts` | Multi-signal detection (DOM, headings, JSON-LD, forms, buttons), SPA navigation handler |
| **Job Detection** | `job-detection.ts` | URL patterns + content heuristics, metadata extraction |
| **Workflow State Machine** | `workflow.ts` | 9 states, transition validation, final submit requires explicit authorization |
| **AI Settings Page** | `ai-settings.tsx` | Provider config, model discovery, task-specific routing, fallback, usage dashboard |
| **Popup UI** | `popup.tsx` | Job detection, resume selection, autofill, AI answers, side panel link |
| **Side Panel UI** | `side_panel.tsx` | Job details, field mappings, AI answers, autofill controls, application tracking |
| **Messaging Layer** | `messaging.ts` | Content ↔ background ↔ popup/side panel communication |
| **Storage Helpers** | `storage.ts` | Profile, settings, resumes, jobs, applications |
| **Integration Tests** | `tests/integration.mjs` | CDP-driven tests against real browser (36 checks passing) |
| **Unit Tests** | `tests/unit.mjs` | Offline logic tests (9 checks passing) |

### ⚠️ Gaps / Incomplete Features

| Missing Feature | Required By Prompt | Effort |
|-----------------|-------------------|--------|
| **Resume Intelligence Engine** | #10 | High |
| - Parse PDF/DOCX | | |
| - Generate job-specific resume | | |
| - ATS keyword optimization | | |
| - Cover letter generation | | |
| - Export DOCX/PDF | | |
| **Candidate Profile Manager** | #11 | Medium |
| - Central profile UI | | |
| - Work experience, education, skills, certifications | | |
| - Secure local caching | | |
| **AI Screening Answer Assistant** | #9 | Medium |
| - Edit/Regenerate/Approve workflow | | |
| - Reusable answer library | | |
| - Copy answer | | |
| **Multi-step Application Automation** | #8 | High |
| - Step detection & navigation | | |
| - Required field tracking | | |
| - State preservation | | |
| **Model Switcher in Popup/Side Panel** | #12.D | Low |
| **Application Tracker** | #19 | Medium |
| - Status tracking (prepared/autofilled/awaiting/submitted/confirmed/failed) | | |
| - Duplicate prevention | | |
| **Resume Upload Support** | #10, #12 | Medium |
| - Detect file inputs | | |
| - User-directed selection workflow | | |
| **Playwright Test Suite** | #16, #20 | High |
| - Synthetic test websites | | |
| - Framework-specific forms (React/Angular/Vue) | | |
| - Shadow DOM, iframe scenarios | | |
| **Provider Implementations** | #2.1 | Medium |
| - Anthropic/Gemini chatStyle handling | | |
| - Custom OpenAI-compatible endpoints | | |
| - LM Studio local endpoint | | |
| **Advanced UI Polish** | #12 | Medium |
| - Model switcher dropdown | | |
| - Task-specific model settings | | |
| - Provider connection status | | |

---

## Upgrade Implementation Plan

### Phase 1: Core Provider & Model Management (Week 1)
1. **Complete provider implementations** — fix Anthropic/Gemini chat request/response parsing
2. **Custom endpoint support** — add `custom` provider with user-defined base URL
3. **LM Studio detection** — auto-detect local endpoint
4. **Model discovery robustness** — handle all error types per spec

### Phase 2: Resume Intelligence Engine (Week 1-2)
1. **PDF/DOCX parsing** — use `pdfjs-dist` + `mammoth` in content script
2. **Master resume parser** — extract sections, skills, experience
3. **Job-specific resume generator** — AI-powered with ATS keywords
4. **Cover letter generator** — AI with candidate profile + job context
5. **Export utilities** — DOCX (docx library), PDF (pdf-lib or server-side)

### Phase 3: Candidate Profile Manager (Week 2)
1. **Profile data model** — personal, contact, experience, education, skills, certifications, projects, achievements, preferences
2. **Profile editor UI** — in side panel / dedicated page
3. **Secure local cache** — encrypted storage for offline autofill

### Phase 4: AI Screening Answer Assistant (Week 2)
1. **Answer workflow** — suggest → edit → regenerate → approve → save
2. **Reusable answer library** — question→answer mapping with tags
3. **UI integration** — side panel answer section

### Phase 5: Multi-step Application Automation (Week 2-3)
1. **Step detection** — identify form sections, progress indicators
2. **Next button detection** — ATS adapters + generic heuristics
3. **State preservation** — workflow.ts already has state machine, extend with step tracking
4. **Required field validation** — prevent advancement with empty required fields

### Phase 6: Application Tracker (Week 3)
1. **Tracker data model** — job, company, URL, source, match score, resume version, status, dates, notes
2. **Tracker UI** — side panel / dedicated page
3. **Duplicate prevention** — URL-based + title+company fuzzy match

### Phase 7: Resume Upload & Advanced Form Handling (Week 3)
1. **File input detection** — scan for `input[type=file]` with accept attributes
2. **User-directed selection** — extension popup shows resume picker, then focuses file input
3. **Custom dropdown handling** — click-to-open, option selection, verification

### Phase 8: Advanced UI (Week 3)
1. **Model switcher** — dropdown in popup & side panel header
2. **Task-specific model settings** — AI settings page already has this, expose in popup
3. **Provider status pills** — connected/invalid/error in popup
3. **Progress indicator** — autofill progress bar

### Phase 9: Playwright Test Suite (Week 3-4)
1. **Test fixtures** — React, Angular, Vue, vanilla, dynamic, multi-step, Shadow DOM, iframe forms
2. **Playwright config** — Chromium + Firefox + WebKit
3. **CI integration** — GitHub Actions workflow

### Phase 10: Polish & Production Build (Week 4)
1. **Run all tests** — fix regressions
2. **Build validation** — TypeScript, manifest, asset verification
3. **Package ZIP** — Chrome Web Store ready
4. **Update AUDIT_REPORT.md**

---

## File-by-File Modification Plan

### New Files to Create
| File | Purpose |
|------|---------|
| `src/lib/resume-parser.ts` | PDF/DOCX parsing, section extraction |
| `src/lib/resume-generator.ts` | Job-specific resume, cover letter, ATS optimization |
| `src/lib/profile-manager.ts` | Central candidate profile CRUD |
| `src/lib/answer-library.ts` | Screening answer CRUD, tagging, reuse |
| `src/lib/application-tracker.ts` | Tracker data model, CRUD, duplicate detection |
| `src/lib/step-detector.ts` | Multi-step form section detection |
| `src/components/ModelSwitcher.tsx` | Reusable model selector dropdown |
| `src/components/ProfileEditor.tsx` | Profile editor UI |
| `src/components/AnswerAssistant.tsx` | Answer suggest/edit/regenerate/approve |
| `src/components/ApplicationTracker.tsx` | Tracker UI |
| `tests/playwright.config.ts` | Playwright configuration |
| `tests/e2e/*.spec.ts` | E2E test scenarios |

### Files to Modify
| File | Changes |
|------|---------|
| `src/lib/providers.ts` | Add LM Studio, fix Anthropic/Gemini chatStyle, add custom endpoint descriptor |
| `src/lib/ai-router.ts` | Add LM Studio, custom provider resolution |
| `src/lib/credentials.ts` | Support custom endpoint baseUrl storage |
| `src/lib/form-engine.ts` | Add file input detection, custom dropdown handling |
| `src/lib/page-detector.ts` | Enhance step detection signals |
| `src/lib/ats-adapters.ts` | Add `fileUploadSelectors`, `stepSelectors` to adapter interface |
| `src/lib/workflow.ts` | Add step tracking, required field validation |
| `src/background/background.ts` | Handle new message types (resume parse, profile CRUD, tracker CRUD) |
| `src/content/content.ts` | Integrate step detector, file upload handling |
| `src/popup/popup.tsx` | Add model switcher, profile link, tracker link |
| `src/side_panel/side_panel.tsx` | Add answer assistant, profile editor, tracker, model switcher |
| `src/ai-settings/ai-settings.tsx` | Add custom provider UI, LM Studio auto-detect |
| `src/main.ts` | Register new context menu items |
| `public/manifest.json` | Add `sidePanel` permission (already there), optional_host_permissions |
| `package.json` | Add `pdfjs-dist`, `mammoth`, `docx`, `pdf-lib`, `playwright` dev deps |
| `vite.config.ts` | Add PDF worker handling, esbuild for content scripts |
| `tests/integration.mjs` | Add new test scenarios |
| `tests/unit.mjs` | Add new unit tests |

---

## Technical Decisions

1. **PDF Parsing**: Use `pdfjs-dist` with worker in content script context. For DOCX, use `mammoth`.
2. **Resume Generation**: Use `docx` library for DOCX export; PDF via `pdf-lib` or print-to-PDF fallback.
3. **AI Provider Calls**: All from background service worker (CORS-safe). Content script relays via messaging.
3. **Credential Storage**: Keep existing AES-GCM + IndexedDB design. Add custom endpoint baseUrl to encrypted record.
4. **State Persistence**: Use `chrome.storage.session` for workflow, `chrome.storage.local` for profile/resumes, `chrome.storage.sync` for settings.
5. **Testing**: Playwright for E2E, existing CDP integration tests for regression.

---

## Acceptance Criteria Checklist

- [ ] Multiple AI providers configurable with user API keys
- [ ] API key validation & model discovery working
- [ ] Model switching without rebuild
- [ ] Task-specific model assignment
- [ ] Fallback models on failure
- [ ] Unknown career sites processed via generic form detection
- [ ] Fields classified & mapped with confidence
- [ ] Autofill values verified
- [ ] Dynamic forms supported (MutationObserver)
- [ ] Multi-step workflows handled
- [ ] Resume selection works
- [ ] AI screening answers with edit/regenerate/approve
- [ ] Application progress tracked
- [ ] User authorization respected
- [ ] Existing functionality operational
- [ ] All critical tests pass
- [ ] Production ZIP generated

---

## Next Steps

1. **Start Phase 1** — Complete provider implementations and custom endpoint support
2. **Add missing dependencies** to package.json
3. **Implement resume parser** and profile manager
4. **Build answer assistant** UI and logic
5. **Extend workflow** for multi-step
6. **Add Playwright tests**
7. **Final build & package**

Ready to begin implementation.
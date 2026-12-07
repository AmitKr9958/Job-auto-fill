# JobPilot Pro — Chrome Extension Release

**Release:** AI JobPilot Pro (Chrome Manifest V3, Chrome-only; Edge targets removed)  
**Latest Verified Package:** `releases/ai-jobpilot-pro-v3.1.0.zip` (367,799 bytes; manifest version `3.0.0`)  
**SHA-256:** `7053485f510595ebaadd1a41ab9ad3295c268681c6cb44762068ec8a12aae549`  
**Build & Checks:** `apps/extension` -> `npm run build` (`tsc` + `build.mjs` / Vite) -> `node tests/unit-universal-engine.mjs` (`5/5`) -> `node tests/unit.mjs` (`9/9`) -> `node tests/run-chrome-cdp.mjs` (`19 PASS / 0 FAIL / 0 SKIPPED`, 1 `BLOCKED` without `JOBPILOT_AI_TEST_ENABLED=true`)  
**Status:** Production hardening candidate verified unpacked in Chrome; not published to the Chrome Web Store.

> The ZIP contains the built `manifest.json` at its root plus the compiled JS/HTML/icons. Extract it before loading, or load the `dist/` folder directly after a build. Do not edit the built files; rebuild from source for changes.

---

## 1. What the extension does / does not do

**Does:** detects job-application forms and fields, maps the candidate profile/skills/experience/education, fills fields for review, generates/assists with content through local Ollama (direct or the local companion), and guides the user through the application.

**Does not:** submit an application automatically. There is no `form.submit` / `requestSubmit` code path. Submit buttons are detected only for review/step detection. Final submission is always an explicit human action. The "Record submission" control is a manual confirmation that the user reviewed the real form and submitted it outside JobPilot; it is not an auto-submit.

**Privacy:** the extension talks to local Ollama (`http://127.0.0.1:11434`) or the loopback companion (`127.0.0.1:11435`) when configured. Hosted providers are opt-in and require the user's explicit key/consent; no hosted key is bundled. Resume text stays local unless the user explicitly chooses a hosted provider. See `docs/SECURITY.md` and `docs/FINAL_RELEASE_AUDIT.md`.

---

## 2. Install (Chrome, unpacked — recommended for a release candidate)

1. Unzip `ai-jobpilot-pro-v3.1.0.zip` to a local folder (for example `C:\Users\<you>\AiJobPilotPro-v3.1.0`). The folder must contain `manifest.json` at its root.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the extracted folder (the one containing `manifest.json`).
5. Pin the extension to the toolbar. Open the popup/side panel to confirm the version and that the local AI status is shown.
6. If Chrome warns about developer-mode extensions, confirm you trust the source (you built/extracted it yourself).

**Package/ZIP install:** Chrome Web Store publishing is not part of this release. If your organization supports enterprise/policy installation or a developer-mode load, use the extracted folder/ZIP contents; do not publish publicly without approval.

**Verify the package before loading:**

```powershell
# Windows PowerShell
Get-FileHash .\releases\ai-jobpilot-pro-v3.1.0.zip -Algorithm SHA256
```

Compare with `7053485f510595ebaadd1a41ab9ad3295c268681c6cb44762068ec8a12aae549` (or [ai-jobpilot-pro-v3.1.0.zip.sha256](file:///C:/Users/amitk/jobpilot-pro/releases/ai-jobpilot-pro-v3.1.0.zip.sha256)). The ZIP should contain `manifest.json` (version `3.0.0`), `background.js`, `content.js`, `popup.html/js`, `side_panel.html/js`, `ai-settings.html/js`, `dashboard.html/js`, and `icons/*`; it should not contain `.map` source maps or secrets.

---

## 3. Local AI configuration

- **Direct Ollama:** ensure Ollama is running on `127.0.0.1:11434` with the model (for example `ollama pull qwen2.5:3b`). The extension can use it directly.
- **Companion (optional):** the loopback companion on `127.0.0.1:11435` adds origin/PNA/token controls for a hosted frontend or browser bridge. If the companion is not running, the local bridge shows offline; the direct Ollama path (if configured) still works. The companion is not exposed publicly.
- **AI settings:** choose the provider/model in the extension's AI settings; the local Ollama path is the default. Hosted providers are opt-in and require a key and explicit consent. Never paste a hosted key into a shared/screenshot context; the extension should not log it.
- The web frontend's settings page shows the server-configured provider; the browser/extension bridge is separate. A local companion shows "offline" in the web UI if no token is present in the browser session; that is expected for the optional bridge.

---

## 4. Test before relying on it

Use a **fixture form or a dummy application**, never a real job application, during acceptance. The repo's fixture servers/mock backend are intended for this. Verify:

1. The extension loads and the popup/side panel/AI settings open.
2. On a test form, it detects the form/fields, maps name/contact/email/phone/links/skills/experience/education, and fills the fields (or shows "needs review").
3. Selects, checkboxes, radios, validation errors, dynamic fields, iframes, and shadow DOM are covered as reported; note any unsupported case.
4. The extension does **not** click submit or submit the form. Confirm the final submit button remains under the user's control.
5. If you use the "Record submission" flow, it requires your explicit manual review/confirmation; it does not submit on its own.
6. AI generation (if used) completes with the local model; if Ollama is down, the extension shows a clear error and falls back to template/manual content, not a fake success.
7. Reload the page/form and confirm detection/filling behaves safely (no duplicate submissions or duplicate field writes).

Record the actual ATS/form, result, and any limitation. Do not claim universal ATS compatibility; coverage is the repository's fixture set plus your tested forms.

---

## 5. Upgrade

1. Build/package the new version (`npm run build`, ZIP, checksum) and verify the manifest version.
2. In `chrome://extensions`, disable/remove the old unpacked extension (or update the loaded folder if your workflow supports it). Note any local data you need to preserve; the extension's storage may persist across versions, but back it up/export if the app supports export.
3. Load the new unpacked folder/ZIP contents. Confirm the version in the popup/settings.
4. Re-run the smoke test in §4 on a fixture. Check AI routing, storage, and the no-submit behavior.
5. If the new version fails, roll back per §6.

**Upgrade cautions:** a major version change may alter form detection, storage keys, or AI settings. Test the upgrade path with your real profile data in a safe environment; do not migrate production data into a test build.

---

## 6. Rollback

1. Disable/remove the new extension in `chrome://extensions`.
2. Reload the previous known-good build folder/ZIP (for example the previous release folder or the rollback package). If the previous package is unavailable, rebuild from the previous commit/tag; do not reinstall a broken build.
3. Confirm the version and re-run the §4 smoke test. Check that any profile/storage data is still accessible; if not, restore the backup/export.
4. If the extension is loading a broken service worker, reload the extension (or Chrome) and check `chrome://extensions` for errors; clear the extension's service-worker state only if you understand the data impact.
5. Record the version, failure, rollback target, and verification.

The repository contains historical release packages under `releases/` (including a rollback package for the prior RC). Use the known-good package for the version you validated; do not mix files from different builds.

---

## 7. Package integrity and known limitations

- **Integrity:** ZIP/SHA-256 above; 15 files; manifest 3.0.0; no source maps. Rebuild if the source changes; do not distribute an unhashed folder as the release.
- **Permissions:** the manifest uses broad host access (`<all_urls>` and a content script on all URLs) to support generic form autofill. This is an accepted risk for the current design; a future release should narrow to job-board hosts or use optional host permissions. Review before distributing to a wider audience.
- **ATS coverage:** the extension was built and tested with the repository's ATS/form fixtures (Greenhouse, Lever, Workday, generic, React, Vue, Angular, iframes, shadow DOM as covered by the existing reports) and source checks. It is **not** claimed to work on every ATS. Real-world ATS regression testing is required before a broad rollout.
- **AI:** local Ollama on CPU can be slow (tens of seconds to minutes per generation). The extension/companion show errors rather than fake success when Ollama is unavailable. Hosted free tiers change; verify model IDs/quotas/privacy before enabling.
- **No auto-submit:** verified by source scan (no `form.submit`/`requestSubmit`) and the manual-review flow. This is a design/source guarantee, not a guarantee against a future code change; keep the check in CI/review.
- **Not published:** no Chrome Web Store listing was created. Public publishing requires explicit approval and a store review/package review.
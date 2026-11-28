/**
 * Content script for job page detection and data extraction
 *
 * This script runs on all web pages and detects job postings,
 * extracts relevant data, and communicates with the background
 * service worker.
 */

import { detectJobPosting, extractJobMetadata } from "../lib/job-detection";
import { sendMessageToBackground } from "../lib/messaging";
import { detectFormFields, applyFieldMappings } from "../lib/form-fields";
import { scanFields, applyUniversalMappings, inaccessibleFrames } from "../lib/form-engine";
import { detectPageContext, watchSPA } from "../lib/page-detector";
import { matchedAdapters } from "../lib/ats-adapters";

// Register content script entry point with Chrome
console.log("[JobPilot Pro] Content script loaded");

// Track the last reported URL to avoid duplicate detection from the observer.
// Declared before processJobDetection() is first invoked to avoid a TDZ error.
let lastReportedUrl = "";

// Detect job postings on page load
const readyState = document.readyState;
if (readyState === "complete" || readyState === "interactive") {
  processJobDetection();
} else {
  document.addEventListener("DOMContentLoaded", processJobDetection);
}

// Also check for DOM mutations (dynamic content)
let fieldRescanTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleFieldRescan() {
  if (fieldRescanTimer) clearTimeout(fieldRescanTimer);
  fieldRescanTimer = setTimeout(() => {
    try {
      detectFormFields(document);
      scanFields(document); // tag Shadow DOM / iframe fields with stable IDs
    } catch { /* ignore transient DOM states */ }
  }, 300);
}

// SPA navigation: re-run detection when the route changes without a reload.
watchSPA(() => {
  lastReportedUrl = "";
  processJobDetection();
  scheduleFieldRescan();
});

const observer = new MutationObserver(() => {
  processJobDetection();
  scheduleFieldRescan();
});

observer.observe(document.body, {
  childList: true,
  subtree: true,
  characterData: true,
});

/**
 * Process job detection on the current page
 */
async function processJobDetection(): Promise<void> {
  try {
    // Report a page at most once — the MutationObserver fires constantly.
    if (window.location.href === lastReportedUrl) return;
    // Check if this is a job page
    const isJobPage = await detectJobPosting();

    if (isJobPage) {
      // Extract job metadata
      const jobMetadata = await extractJobMetadata();

      if (jobMetadata) {
        lastReportedUrl = window.location.href;
        // Send detected job data to background
        await sendMessageToBackground({
          type: "JOB_DETECTED",
          data: {
            ...jobMetadata,
            detectedAt: new Date().toISOString(),
          },
        });

        console.log("[JobPilot Pro] Job detected and sent to background");
      }
    }
  } catch (error) {
    console.error("[JobPilot Pro] Detection error:", error);
  }
}

// Listen for messages from the background service worker
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "JOBPILOT_DETECT") {
    detectJobPosting()
      .then(async (isJobPage: boolean) => {
        if (!isJobPage) return { type: "JOB_DETECTED", data: null, detected: false };
        const data = await extractJobMetadata();
        return { type: "JOB_DETECTED", data, detected: !!data };
      })
      .then((result: any) => {
        sendResponse({ ...result, success: result.detected });
      })
      .catch((error: any) => {
        console.error("[JobPilot Pro] Detection error:", error);
        sendResponse({
          type: "ERROR",
          error: error.message,
          detected: false,
          success: false,
        });
      });
    return true;
  }

  if (message.type === "JOBPILOT_DETECT_FIELDS") {
    try {
      const fields = detectFormFields(document);
      sendResponse({ type: "FIELDS_DETECTED", data: fields, success: true });
    } catch (error: any) {
      sendResponse({ type: "ERROR", error: error.message, success: false });
    }
    return true;
  }

  if (message.type === "JOBPILOT_AUTOFILL") {
    try {
      const result = applyFieldMappings(message.mappings || [], document);
      sendResponse({ type: "AUTOFILL_COMPLETE", ...result });
    } catch (error: any) {
      sendResponse({ type: "ERROR", error: error.message, success: false });
    }
    return true;
  }

  if (message.type === "JOBPILOT_PAGE_CONTEXT") {
    try {
      const detection = detectPageContext(document, location.href);
      const adapters = matchedAdapters({
        url: location.href,
        title: document.title,
        bodyText: document.body?.innerText || "",
      }).map((a) => ({ id: a.id, label: a.label }));
      const fields = scanFields(document);
      sendResponse({
        type: "PAGE_CONTEXT",
        success: true,
        data: {
          ...detection,
          adapters,
          inaccessibleFrames: inaccessibleFrames(document),
          fieldCount: fields.length,
          needsReview: fields.filter((f) => f.needsApproval).length,
          highConfidence: fields.filter((f) => f.confidence >= 0.8).length,
        },
      });
    } catch (error: any) {
      sendResponse({ type: "ERROR", error: error.message, success: false });
    }
    return true;
  }

  if (message.type === "JOBPILOT_SCAN_FIELDS") {
    try {
      sendResponse({ type: "FIELDS_SCANNED", success: true, data: scanFields(document) });
    } catch (error: any) {
      sendResponse({ type: "ERROR", error: error.message, success: false });
    }
    return true;
  }

  if (message.type === "JOBPILOT_UNIVERSAL_AUTOFILL") {
    try {
      const result = applyUniversalMappings(message.mappings || [], {
        overwrite: message.overwrite === true,
        allowSensitive: message.allowSensitive === true,
      });
      sendResponse({ type: "UNIVERSAL_AUTOFILL_COMPLETE", ...result });
    } catch (error: any) {
      sendResponse({ type: "ERROR", error: error.message, success: false });
    }
    return true;
  }

  if (message.type === "JOBPILOT_GET_PROFILE") {
    // Fetch profile from storage
    chrome.storage.sync.get(["profile"], (result) => {
      sendResponse({
        type: "PROFILE_FETCHED",
        profile: result.profile || null,
      });
    });
    return true;
  }

  if (message.type === "JOBPILOT_GET_RESUMES") {
    chrome.storage.sync.get(["resumes"], (result) => {
      sendResponse({
        type: "RESUMES_FETCHED",
        resumes: result.resumes || [],
      });
    });
    return true;
  }

  return false;
});

// Expose helpers for popup/side panel
export {
  processJobDetection,
  detectJobPosting,
  extractJobMetadata,
  detectFormFields,
  applyFieldMappings,
  scanFields,
  applyUniversalMappings,
  detectPageContext,
};

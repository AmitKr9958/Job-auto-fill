// Entry point for the Chrome Extension
// This file is compiled to background/background.js via Vite

console.log("AI JobPilot Pro extension loaded");

// Import and initialize the background service worker
import("./background/background");

// Listen for extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log("AI JobPilot Pro extension installed");
  // Initialize default settings in local storage only
  chrome.storage.local.get(["aiJobPilotPro_settings"], (result) => {
    if (!result.aiJobPilotPro_settings) {
      chrome.storage.local.set({
        aiJobPilotPro_settings: {
          enabled: true,
          autoFillMode: "assisted",
          aiProvider: "ollama",
          aiBaseUrl: "http://127.0.0.1:11434/v1",
          aiModel: "qwen2.5:3b",
          temperature: 0.3,
          showNotifications: true,
        },
      });
      console.log("Default settings initialized");
    }
  });

  // Create context menu items
  chrome.contextMenus.create({
    id: "jobpilot_pro_detect",
    title: "JobPilot Pro: Detect & match this job",
    contexts: ["page"],
  });

  chrome.contextMenus.create({
    id: "jobpilot_pro_open_dashboard",
    title: "JobPilot Pro: Open dashboard",
    contexts: ["page"],
  });

  console.log("Context menu items created");
});

// Listen for message from content scripts or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "JOBPILOT_DETECT") {
    detectJob(message.pageId)
      .then((jobData) => {
        sendResponse({ type: "JOB_DETECTED", data: jobData });
      })
      .catch((error) => {
        console.error("Detection error:", error);
        sendResponse({ type: "ERROR", error: error.message });
      });
    return true; // Keep the message channel open for async response
  }

  if (message.type === "JOBPILOT_AUTOFILL_REQUEST") {
    handleAutofillRequest(message)
      .then((result) => {
        sendResponse(result);
      })
      .catch((error) => {
        console.error("Autofill error:", error);
        sendResponse({ type: "ERROR", error: error.message });
      });
    return true;
  }

  // Default: respond immediately
  return false;
});

// Initialize the extension
async function initialize() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const { id: tabId, url } = tab || {};

    // Set initial state
    await chrome.storage.session.set({
      aiJobPilotPro: {
        currentTab: tabId,
        currentTabUrl: url,
        detectedJob: null,
        autofillState: "idle",
        lastActivity: new Date().toISOString(),
      },
    });

    console.log("AI JobPilot Pro extension initialized");
  } catch (error) {
    console.error("Initialization error:", error);
  }
}

initialize();

// ─── Core functionality implementations ───

/**
 * Detect and match a job on the current page
 */
async function detectJob(pageId: string | undefined) {
  const jobData = {
    title: "Detected Job",
    company: "JobPilot Pro",
    url: window.location.href,
    description: "",
    matchScore: 0,
    detectedAt: new Date().toISOString(),
    source: "extension_autodetect",
  };

  // In a real implementation, this would:
  // 1. Extract job title, company, location, salary from the page
  // 2. Fetch the job description
  // 3. Send to the backend for AI matching
  // 4. Return the matched job data

  return jobData;
}

/**
 * Handle autofill request from popup or side panel
 */
async function handleAutofillRequest(request: any) {
  const { jobId, resumeId, mode } = request;

  // Fetch the applied resume
  const resume = await fetchResume(resumeId);
  if (!resume) {
    throw new Error("No valid resume selected");
  }

  // Get candidate profile
  const profile = await fetchProfile();

  // Detect form fields on the current page
  const fields = await detectFormFields();

  // Map profile data to form fields
  const mappings = mapProfileToFields(profile, fields);

  // Fill the form fields
  const filled = await fillFormFields(mappings);

  // Return the autofill result
  return {
    type: "AUTOFILL_COMPLETE",
    filledFields: filled.length,
    totalFields: mappings.length,
    fieldsFilled: filled,
    fieldsSkipped: mappings.filter((m) => !m.filled).length,
  };
}

/**
 * Fetch a resume from storage
 */
async function fetchResume(id: string) {
  return new Promise((resolve) => {
    chrome.storage.local.get(["resumes"], (result) => {
      const resumes = result.resumes || [];
      const resume = resumes.find((r: any) => r.id === id) || resumes.find((r: any) => r.isMaster);
      resolve(resume || null);
    });
  });
}

/**
 * Fetch the candidate profile
 */
async function fetchProfile() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["profile"], (result) => {
      resolve(result.profile || null);
    });
  });
}

/**
 * Detect form fields on the current page
 */
async function detectFormFields(): Promise<any[]> {
  return new Promise((resolve) => {
    // This would use Chrome's scripting API to detect form fields
    // In a real implementation, this would use DOM queries
    resolve([]);
  });
}

/**
 * Map profile data to form fields
 */
function mapProfileToFields(profile: any, fields: any[]) {
  const mappings = [];

  // Map basic fields
  if (profile.name && fields.find((f: any) => f.name === "full_name")) {
    mappings.push({ fieldId: "full_name", value: profile.name, filled: true });
  }
  if (profile.email && fields.find((f: any) => f.name === "email")) {
    mappings.push({ fieldId: "email", value: profile.email, filled: true });
  }
  if (profile.phone && fields.find((f: any) => f.name === "phone")) {
    mappings.push({ fieldId: "phone", value: profile.phone, filled: true });
  }

  // Add more mappings as needed
  return mappings;
}

/**
 * Fill form fields on the current page
 */
async function fillFormFields(mappings: any[]) {
  const filled: string[] = [];

  for (const mapping of mappings) {
    try {
      // Focus the field
      const field = document.getElementById(mapping.fieldId) as HTMLInputElement;
      if (field) {
        field.value = mapping.value;
        filled.push(mapping.fieldId);
      }
    } catch (error) {
      console.warn(`Failed to fill field ${mapping.fieldId}:`, error);
    }
  }

  return filled;
}

// Export for Vite
export {
  detectJob,
  handleAutofillRequest,
  fetchResume,
  fetchProfile,
  detectFormFields,
  mapProfileToFields,
  fillFormFields,
};

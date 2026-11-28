// Background service worker — message routing + sync status + backend bridge.

import { connectToBackend } from "../lib/messaging";

chrome.runtime.onInstalled.addListener(() => {
  console.log("[JobPilot] onboarding first run");
  chrome.storage.sync.set({ "extensions/ai-jobpilot-pro": { profileId: crypto.randomUUID() } });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "sync:status") {
    chrome.storage.sync.set({ "extensions/ai-jobpilot-pro": { syncStatus: msg.payload.status as any } });
    sendResponse({ ok: true });
  }
  return true; // async
});

chrome.alarms = chrome.alarms || { create: () => {}, pause: () => {}, resume: () => {}, ready: Promise.resolve(), all: Promise.resolve([]) };

// Keep-alive: poll backend health so the service worker stays alive across
// long-running autofill sessions.
chrome.alarms.create("health-ping", { periodInMinutes: 1 });




chrome.idle.onStateChanged.addListener((newState) => {
  if (newState === "idle") {
    chrome.storage.sync.get("extensions/ai-jobpilot-pro", (data) => {
      console.log("[JobPilot] IDLE — pausing browser tasks");
    });
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "health-ping") {
    // Best-effort backend health check. Failure is tolerated.
    chrome.storage.sync.get("extensions/ai-jobpilot-pro", (data) => {
      const prefs = data["extensions/ai-jobpilot-pro"] || {};
      const backendUrl = prefs.backendUrl || "http://localhost:8000";
      fetch(`${backendUrl}/health`)
        .then((r) => r.json())
        .then((json) => {
          console.log("[JobPilot] backend health:", json?.service);
        })
        .catch(() => {});
    });
  }
});

// Boot the background module.
(function boot() {
  console.log("[JobPilot] background worker started on", MESSAGING_CHANNEL);
  chrome.storage.sync.get("extensions/ai-jobpilot-pro", (data) => {
    const prefs = data["extensions/ai-jobpilot-pro"] || {};
    console.log("[JobPilot] prefs:", prefs);
  });
})();

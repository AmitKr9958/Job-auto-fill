// Chrome Storage helpers (persistent profile, settings, session state).

import type { AutofillMode, SyncStatus } from "./types";

export interface ExtensionPrefs {
  profileId: string; // persistent profile identifier
  autofillMode: AutofillMode;
  aiProvider: string;
  aiBaseUrl: string;
  aiModel: string;
  backendUrl: string;
  syncStatus: SyncStatus;
  lastDetectedJobUrl: string;
  lastDetectedJobTitle: string;
  lastDetectedCompany: string;
  lastFold: number;
}

const KEY = "extensions/ai-jobpilot-pro";

const DEFAULTS: ExtensionPrefs = {
  profileId: crypto.randomUUID(),
  autofillMode: "assisted",
  aiProvider: "ollama",
  aiBaseUrl: "http://127.0.0.1:11434/v1",
  aiModel: "gemma4:12b",
  backendUrl: "http://localhost:8000/v1",
  syncStatus: "disconnected",
  lastDetectedJobUrl: "",
  lastDetectedJobTitle: "",
  lastDetectedCompany: "",
  lastFold: 0,
};

export function getPrefs(): Promise<ExtensionPrefs> {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.get(KEY, (data) => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
      const merged = { ...DEFAULTS, ...data[KEY] };
      resolve(merged);
    });
  });
}

export function setPrefs(prefs: Partial<ExtensionPrefs>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.get(KEY, (data) => {
      const merged = { ...DEFAULTS, ...data[KEY], ...prefs };
      chrome.storage.sync.set({ [KEY]: merged }, () => {
        if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
        resolve();
      });
    });
  });
}

export function clearPrefs(): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.remove(KEY, () => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
      resolve();
    });
  });
}

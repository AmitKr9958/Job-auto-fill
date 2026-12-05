/**
 * Local storage utilities for Chrome Extension.
 *
 * Security & privacy invariants:
 * - Sensitive profile, resume, job, and application data are stored ONLY in
 *   ``chrome.storage.local`` (never ``chrome.storage.sync``) so PII is not
 *   uploaded to Google Sync servers.
 * - Handles ``chrome.runtime.lastError`` (including quota exceeded errors).
 * - Provides explicit JSON export and full local wipe controls.
 */

import { generateId } from "./messaging";

export const STORAGE_KEYS = {
  PROFILE: "profile",
  SETTINGS: "settings",
  MASTER_RESUME: "master_resume",
  RESUMES: "resumes",
  JOBS: "jobs",
  APPLICATIONS: "applications",
  NOTIFICATIONS: "notifications",
  AVATAR: "avatar",
  DRAFTS: "drafts",
};

export async function getStorage<T = any>(key: string, defaultValue: T): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([key], (result) => {
      if (chrome.runtime?.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve((result as Record<string, any>)[key] ?? defaultValue);
    });
  });
}

export async function setStorage<T = any>(key: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [key]: value }, () => {
      if (chrome.runtime?.lastError) {
        const msg = chrome.runtime.lastError.message || "Storage write failed";
        if (/quota/i.test(msg)) {
          reject(new Error("Extension local storage quota exceeded. Export or delete old data in Settings."));
          return;
        }
        reject(new Error(msg));
        return;
      }
      resolve();
    });
  });
}

export async function getMultipleStorage(keys: string[]): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (result) => {
      if (chrome.runtime?.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result as Record<string, any>);
    });
  });
}

export async function setMultipleStorage(values: Record<string, any>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(values, () => {
      if (chrome.runtime?.lastError) {
        const msg = chrome.runtime.lastError.message || "Storage write failed";
        reject(new Error(/quota/i.test(msg) ? "Extension local storage quota exceeded." : msg));
        return;
      }
      resolve();
    });
  });
}

export async function removeStorage(key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.remove(key, () => {
      if (chrome.runtime?.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

export async function clearStorage(): Promise<void> {
  const extraKeys = [
    "candidate_profile",
    "answer_library",
    "v3_jobs",
    "company_watchlist",
    "saved_searches",
    "ai_config",
    "ai_usage",
    "ai_custom_providers",
    "bridge_allowed_origins",
    "backendUrl",
    "ai_backend_url",
  ];
  const keys = Array.from(new Set([...Object.values(STORAGE_KEYS), ...extraKeys]));
  await new Promise<void>((resolve, reject) => {
    chrome.storage.local.remove(keys, () => {
      if (chrome.runtime?.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
  // Also purge any legacy sync keys from older versions so no PII lingers in sync.
  try {
    await new Promise<void>((resolve) => {
      chrome.storage.sync.remove(["profile", "settings", "resumes", "jobs", "applications", "backendUrl", "ai_backend_url"], () => resolve());
    });
  } catch { /* ignore if sync unavailable */ }
}

export async function exportLocalUserData(): Promise<Record<string, any>> {
  const keys = [
    STORAGE_KEYS.PROFILE,
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.MASTER_RESUME,
    STORAGE_KEYS.RESUMES,
    STORAGE_KEYS.JOBS,
    STORAGE_KEYS.APPLICATIONS,
    STORAGE_KEYS.NOTIFICATIONS,
  ];
  const data = await getMultipleStorage(keys);
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: "3.1",
    data,
  };
}

// ─── Profile Helpers ───

export async function getProfile(): Promise<any> {
  return getStorage(STORAGE_KEYS.PROFILE, null);
}

export async function setProfile(profile: any): Promise<void> {
  await setStorage(STORAGE_KEYS.PROFILE, profile);
}

// ─── Settings Helpers ───

export async function getSettings(): Promise<any> {
  return getStorage(STORAGE_KEYS.SETTINGS, {
    autoFillMode: "assisted",
    aiProvider: "ollama",
    aiBaseUrl: "http://127.0.0.1:11434/v1",
    aiModel: "qwen2.5:3b",
    temperature: 0.3,
    showNotifications: true,
    autoApply: false,
    dailyApplicationLimit: 5,
    maxConcurrentTasks: 1,
    retryLimit: 3,
    cooldownPeriod: 60,
  });
}

export async function setSettings(settings: any): Promise<void> {
  await setStorage(STORAGE_KEYS.SETTINGS, settings);
}

// ─── Master Resume Helpers ───

export async function getMasterResume(): Promise<any> {
  return getStorage(STORAGE_KEYS.MASTER_RESUME, null);
}

export async function setMasterResume(resume: any): Promise<void> {
  await setStorage(STORAGE_KEYS.MASTER_RESUME, resume);
}

// ─── Resumes Helpers ───

export async function getResumes(): Promise<any[]> {
  return getStorage(STORAGE_KEYS.RESUMES, []);
}

export async function setResumes(resumes: any[]): Promise<void> {
  await setStorage(STORAGE_KEYS.RESUMES, resumes);
}

export async function addResume(resume: any): Promise<string> {
  const resumes = await getResumes();
  const id = generateId();
  const newResume = {
    ...resume,
    id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await setResumes([...resumes, newResume]);
  return id;
}

export async function updateResume(id: string, updates: any): Promise<void> {
  const resumes = await getResumes();
  const updated = resumes.map((r: any) =>
    r.id === id ? { ...r, ...updates, updatedAt: new Date().toISOString() } : r
  );
  await setResumes(updated);
}

export async function deleteResume(id: string): Promise<void> {
  const resumes = await getResumes();
  await setResumes(resumes.filter((r: any) => r.id !== id));
}

// ─── Jobs Helpers ───

export async function getJobs(): Promise<any[]> {
  return getStorage(STORAGE_KEYS.JOBS, []);
}

export async function setJobs(jobs: any[]): Promise<void> {
  // Data minimization: retain at most 200 most recent jobs locally to prevent quota bloat.
  await setStorage(STORAGE_KEYS.JOBS, jobs.slice(-200));
}

export async function addJob(job: any): Promise<string> {
  const jobs = await getJobs();
  const id = generateId();
  const newJob = {
    ...job,
    id,
    addedAt: new Date().toISOString(),
  };
  await setJobs([...jobs, newJob]);
  return id;
}

export async function updateJob(id: string, updates: any): Promise<void> {
  const jobs = await getJobs();
  const updated = jobs.map((j: any) =>
    j.id === id ? { ...j, ...updates, updatedAt: new Date().toISOString() } : j
  );
  await setJobs(updated);
}

export async function deleteJob(id: string): Promise<void> {
  const jobs = await getJobs();
  await setJobs(jobs.filter((j: any) => j.id !== id));
}

export async function getJobById(id: string): Promise<any | null> {
  const jobs = await getJobs();
  return jobs.find((j: any) => String(j.id) === String(id)) || null;
}

export async function storeJob(job: any): Promise<string> {
  return addJob(job);
}

export async function storeApplication(application: any): Promise<string> {
  return addApplication(application);
}

// ─── Applications Helpers ───

export async function getApplications(): Promise<any[]> {
  return getStorage(STORAGE_KEYS.APPLICATIONS, []);
}

export async function setApplications(apps: any[]): Promise<void> {
  await setStorage(STORAGE_KEYS.APPLICATIONS, apps);
}

export async function addApplication(application: any): Promise<string> {
  const apps = await getApplications();
  const id = generateId();
  const newApp = {
    ...application,
    id,
    appliedAt: new Date().toISOString(),
    status: application?.status || "pending_review",
  };
  await setApplications([...apps, newApp]);
  return id;
}

export async function updateApplication(id: string, updates: any): Promise<void> {
  const apps = await getApplications();
  const updated = apps.map((a: any) =>
    a.id === id ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a
  );
  await setApplications(updated);
}

export async function deleteApplication(id: string): Promise<void> {
  const apps = await getApplications();
  await setApplications(apps.filter((a: any) => a.id !== id));
}

// ─── Notifications Helpers ───

export async function getNotifications(): Promise<any[]> {
  return getStorage(STORAGE_KEYS.NOTIFICATIONS, []);
}

export async function setNotifications(notifications: any[]): Promise<void> {
  await setStorage(STORAGE_KEYS.NOTIFICATIONS, notifications.slice(-100));
}

export async function addNotification(notification: any): Promise<string> {
  const notifications = await getNotifications();
  const id = generateId();
  const newNotification = {
    ...notification,
    id,
    timestamp: new Date().toISOString(),
  };
  await setNotifications([...notifications, newNotification]);
  return id;
}

export async function clearNotifications(): Promise<void> {
  await removeStorage(STORAGE_KEYS.NOTIFICATIONS);
}

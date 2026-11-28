/**
 * Storage utilities for Chrome Extension
 *
 * Handles persistent storage of user data, profiles, resumes,
 * jobs, applications, and settings using Chrome's storage APIs.
 */

import { generateId } from "./messaging";

/**
 * Storage keys for the extension
 */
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

/**
 * Get a value from Chrome storage
 */
export async function getStorage<T = any>(key: string, defaultValue: T): Promise<T> {
  return new Promise((resolve) => {
    chrome.storage.sync.get([key], (result) => {
      resolve((result as Record<string, any>)[key] ?? defaultValue);
    });
  });
}

/**
 * Set a value in Chrome storage
 */
export async function setStorage<T = any>(key: string, value: T): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.sync.set({ [key]: value }, () => {
      resolve();
    });
  });
}

/**
 * Get multiple values from Chrome storage
 */
export async function getMultipleStorage(keys: string[]): Promise<Record<string, any>> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(keys, (result) => {
      resolve(result as Record<string, any>);
    });
  });
}

/**
 * Set multiple values in Chrome storage
 */
export async function setMultipleStorage(values: Record<string, any>): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.sync.set(values, () => {
      resolve();
    });
  });
}

/**
 * Remove a value from Chrome storage
 */
export async function removeStorage(key: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.sync.remove(key, () => {
      resolve();
    });
  });
}

/**
 * Clear all JobPilot Pro storage
 */
export async function clearStorage(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.sync.remove(["profile", "settings", "resumes", "jobs", "applications"], () => {
      resolve();
    });
  });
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
    aiModel: "gemma4:12b",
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

/**
 * Add a new resume
 */
export async function addResume(resume: any): Promise<string> {
  const resumes = await getResumes();
  const id = generateId();
  const newResume = {
    ...resume,
    id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const updatedResumes = [...resumes, newResume];
  await setResumes(updatedResumes);
  return id;
}

/**
 * Update an existing resume
 */
export async function updateResume(id: string, updates: any): Promise<void> {
  const resumes = await getResumes();
  const updated = resumes.map((r: any) =>
    r.id === id ? { ...r, ...updates, updatedAt: new Date().toISOString() } : r
  );
  await setResumes(updated);
}

/**
 * Delete a resume
 */
export async function deleteResume(id: string): Promise<void> {
  const resumes = await getResumes();
  const updated = resumes.filter((r: any) => r.id !== id);
  await setResumes(updated);
}

// ─── Jobs Helpers ───

export async function getJobs(): Promise<any[]> {
  return getStorage(STORAGE_KEYS.JOBS, []);
}

export async function setJobs(jobs: any[]): Promise<void> {
  await setStorage(STORAGE_KEYS.JOBS, jobs);
}

/**
 * Add a new job
 */
export async function addJob(job: any): Promise<string> {
  const jobs = await getJobs();
  const id = generateId();
  const newJob = {
    ...job,
    id,
    addedAt: new Date().toISOString(),
  };
  const updatedJobs = [...jobs, newJob];
  await setJobs(updatedJobs);
  return id;
}

/**
 * Update an existing job
 */
export async function updateJob(id: string, updates: any): Promise<void> {
  const jobs = await getJobs();
  const updated = jobs.map((j: any) =>
    j.id === id ? { ...j, ...updates, updatedAt: new Date().toISOString() } : j
  );
  await setJobs(updated);
}

/**
 * Delete a job
 */
export async function deleteJob(id: string): Promise<void> {
  const jobs = await getJobs();
  const updated = jobs.filter((j: any) => j.id !== id);
  await setJobs(updated);
}

/**
 * Get a job by ID
 */
export async function getJobById(id: string): Promise<any | null> {
  const jobs = await getJobs();
  return jobs.find((j: any) => j.id === id) || null;
}

/**
 * Add a new job to storage
 */
export async function storeJob(job: any): Promise<string> {
  return addJob(job);
}

/**
 * Add a new application to storage
 */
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

/**
 * Add a new application
 */
export async function addApplication(application: any): Promise<string> {
  const apps = await getApplications();
  const id = generateId();
  const newApp = {
    ...application,
    id,
    appliedAt: new Date().toISOString(),
    status: "pending_review",
  };
  const updatedApps = [...apps, newApp];
  await setApplications(updatedApps);
  return id;
}

/**
 * Update an existing application
 */
export async function updateApplication(id: string, updates: any): Promise<void> {
  const apps = await getApplications();
  const updated = apps.map((a: any) =>
    a.id === id ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a
  );
  await setApplications(updated);
}

/**
 * Delete an application
 */
export async function deleteApplication(id: string): Promise<void> {
  const apps = await getApplications();
  const updated = apps.filter((a: any) => a.id !== id);
  await setApplications(updated);
}

// ─── Notifications Helpers ───

export async function getNotifications(): Promise<any[]> {
  return getStorage(STORAGE_KEYS.NOTIFICATIONS, []);
}

export async function setNotifications(notifications: any[]): Promise<void> {
  await setStorage(STORAGE_KEYS.NOTIFICATIONS, notifications);
}

export async function addNotification(notification: any): Promise<string> {
  const notifications = await getNotifications();
  const id = generateId();
  const newNotification = {
    ...notification,
    id,
    timestamp: new Date().toISOString(),
  };
  const updated = [...notifications, newNotification];
  await setNotifications(updated);
  return id;
}

/**
 * Clear all notifications
 */
export async function clearNotifications(): Promise<void> {
  await removeStorage(STORAGE_KEYS.NOTIFICATIONS);
}

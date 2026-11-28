/**
 * Messaging utilities for Chrome Extension communication
 *
 * Handles message passing between:
 * - Content scripts and background service worker
 * - Popup and background service worker
 * - Side panel and background service worker
 */

/**
 * Send a message to the background service worker
 */
export async function sendMessageToBackground<T = any>(
  message: T
): Promise<any> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Send a message to the current tab's content script
 */
export async function sendMessageToContent<T = any>(
  message: T,
  tabId?: number
): Promise<any> {
  const targetTab = tabId || (await getCurrentTabId());
  if (!targetTab) {
    throw new Error("No active tab found");
  }

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(targetTab, message, (response) => {
      if (chrome.runtime.lastError) {
        // Content script might not be injected
        if ((chrome.runtime.lastError as Error).message.includes("Could not establish connection")) {
          console.warn("[JobPilot Pro] Content script not injected");
          resolve({ type: "NO_CONTENT_SCRIPT", error: "Content script not found" });
        } else {
          reject(new Error(chrome.runtime.lastError.message));
        }
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Get the ID of the current active tab
 */
export async function getCurrentTabId(): Promise<number | null> {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs[0]?.id || null);
    });
  });
}

/**
 * Open the extension's side panel
 */
export async function openSidePanel(): Promise<void> {
  try {
    if ((chrome as any).sidePanel) {
      await (chrome as any).sidePanel.setPanelHeight({ height: 500, tabId: await getCurrentTabId() });
      await (chrome as any).sidePanel.open({ tabId: await getCurrentTabId() });
    }
  } catch (error) {
    console.error("[JobPilot Pro] Failed to open side panel:", error);
    // Fallback: open the extension popup
    (chrome as any).action.openPopup?.();
  }
}

/**
 * Send a message to the extension action (popup)
 */
export async function sendMessageToAction<T = any>(
  message: T
): Promise<any> {
  return new Promise((resolve, reject) => {
    // Open the popup first
    chrome.action.openPopup().then(() => {
      // Send message after popup opens
      setTimeout(() => {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      }, 100);
    }).catch(() => {
      // Popup is already open, send message directly
      chrome.runtime.sendMessage(message, resolve);
    });
  });
}

/**
 * Generate a unique ID for storing data
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Deep clone an object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

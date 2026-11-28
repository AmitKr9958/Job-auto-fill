/**
 * Local secret store for AI provider credentials.
 *
 * Design notes (honest disclosure):
 * - chrome.storage is NOT inherently encrypted. Secrets are therefore encrypted
 *   with AES-GCM using a non-extractable CryptoKey held in IndexedDB, and only
 *   the ciphertext is written to chrome.storage.local.
 * - This protects against casual inspection of extension storage exports, but
 *   it is NOT equivalent to a server-side credential vault. Anyone with code
 *   execution in the extension origin can request a decryption. For production
 *   use, configure an authenticated backend AI gateway instead; this extension
 *   supports that via the "custom" provider base URL.
 * - Credentials are never written to chrome.storage.sync, content scripts,
 *   logs, error messages, or telemetry.
 */

const DB_NAME = "jobpilot-secrets";
const STORE = "keys";
const KEY_ID = "ai-master";
const STORAGE_KEY = "ai_credentials";

interface CipherRecord {
  iv: number[];
  data: number[];
  updatedAt: string;
  encryption: "AES-GCM";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getKey(): Promise<CryptoKey> {
  const db = await openDb();
  try {
    const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY_ID);
      req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
      req.onerror = () => reject(req.error);
    });
    if (existing) return existing;

    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(key, KEY_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return key;
  } finally {
    db.close();
  }
}

function readAll(): Promise<Record<string, CipherRecord>> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (result: any) => resolve(result?.[STORAGE_KEY] || {}));
  });
}

function writeAll(records: Record<string, CipherRecord>): Promise<void> {
  return new Promise((resolve) => chrome.storage.local.set({ [STORAGE_KEY]: records }, resolve));
}

/** Store an API key encrypted. Empty/blank keys remove the entry. */
export async function putCredential(providerId: string, apiKey: string): Promise<void> {
  const records = await readAll();
  if (!apiKey || !apiKey.trim()) {
    delete records[providerId];
    await writeAll(records);
    return;
  }
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(apiKey.trim()));
  records[providerId] = {
    iv: Array.from(iv),
    data: Array.from(new Uint8Array(encrypted)),
    updatedAt: new Date().toISOString(),
    encryption: "AES-GCM",
  };
  await writeAll(records);
}

/** Retrieve a plaintext key. Call only from background / settings page. */
export async function getCredential(providerId: string): Promise<string | null> {
  const record = (await readAll())[providerId];
  if (!record) return null;
  try {
    const key = await getKey();
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(record.iv) },
      key,
      new Uint8Array(record.data)
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

export async function deleteCredential(providerId: string): Promise<void> {
  const records = await readAll();
  delete records[providerId];
  await writeAll(records);
}

export interface CredentialMeta {
  providerId: string;
  configured: boolean;
  masked: string | null;
  updatedAt: string | null;
  encryption: "AES-GCM" | null;
}

/** Metadata only — safe to send to any extension UI. Never includes plaintext. */
export async function listCredentialMeta(): Promise<CredentialMeta[]> {
  const records = await readAll();
  return Object.keys(records).map((providerId) => {
    const r = records[providerId];
    return {
      providerId,
      configured: true,
      masked: "••••••••",
      updatedAt: r.updatedAt || null,
      encryption: r.encryption || null,
    };
  });
}

export function maskSecret(secret: string): string {
  if (!secret) return "";
  if (secret.length <= 4) return "••••";
  return "••••••••" + secret.slice(-4);
}

/** Replace every known secret in a string before logging or displaying it. */
export function redactSecrets(text: string, secrets: Array<string | null | undefined>): string {
  let out = String(text ?? "");
  for (const s of secrets) {
    if (!s || s.length < 4) continue;
    out = out.split(s).join("[redacted]");
  }
  return out;
}

/** Return all configured plaintext secrets for redaction of aggregate errors. */
export async function getAllCredentialsForRedaction(): Promise<string[]> {
  const records = await readAll();
  const values = await Promise.all(Object.keys(records).map((id) => getCredential(id)));
  return values.filter(Boolean) as string[];
}

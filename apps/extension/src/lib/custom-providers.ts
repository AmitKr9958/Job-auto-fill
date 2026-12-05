/**
 * Custom AI provider registry — additive to providers.ts.
 *
 * Allows user-defined OpenAI-compatible providers to be configured entirely
 * from the UI. No secrets are stored here; custom headers are accepted but
 * secret-looking values are rejected so keys never live in config/export.
 */
import type { ProviderDescriptor } from "./providers";
import { PROVIDERS } from "./providers";

export interface CustomProviderDescriptor extends ProviderDescriptor {
  customHeaders?: Record<string, string>;
  timeoutMs?: number;
  createdAt: string;
  updatedAt: string;
}

export const CUSTOM_PROVIDERS_KEY = "ai_custom_providers";

let registry: CustomProviderDescriptor[] = [];
const BUILTIN_IDS = new Set(PROVIDERS.map((p) => p.id));

export function isBuiltinProvider(id: string): boolean { return BUILTIN_IDS.has(id); }

export function setCustomProviderRegistry(list: CustomProviderDescriptor[]): void {
  registry = Array.isArray(list) ? list.slice() : [];
}

export function getCustomProviders(): CustomProviderDescriptor[] {
  return registry.slice();
}

export function findCustomProvider(id: string): CustomProviderDescriptor | null {
  return registry.find((p) => p.id === id) || null;
}

/** Validate a user-supplied provider descriptor. Returns a normalized copy or
 * throws a human-readable error. Never accepts a key in `customHeaders`. */
export function validateCustomProvider(input: any): CustomProviderDescriptor {
  if (!input || typeof input !== "object") throw new Error("Provider configuration is required.");
  const id = String(input.id || "").trim();
  const label = String(input.label || "").trim();
  const baseUrl = String(input.baseUrl || "").trim();
  if (!/^[a-z0-9_-]{3,32}$/i.test(id)) throw new Error("Provider ID must be 3–32 letters, numbers, _ or -.");
  if (BUILTIN_IDS.has(id)) throw new Error("That provider ID is reserved. Edit the built-in provider instead.");
  if (!label || label.length > 60) throw new Error("Provider name is required (max 60 characters).");
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("Base URL must be a valid URL.");
  }
  const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
    throw new Error("Use HTTPS for remote custom providers (plain HTTP is allowed only for localhost/127.0.0.1).");
  }

  const auth = ["none", "bearer", "x-api-key", "query-key"].includes(input.auth) ? input.auth : "bearer";
  const chatStyle = ["openai", "anthropic", "gemini"].includes(input.chatStyle) ? input.chatStyle : "openai";
  const timeoutMs = Number(input.timeoutMs);

  // Headers: keep only safe, non-secret header names/values.
  const customHeaders: Record<string, string> = {};
  if (input.customHeaders && typeof input.customHeaders === "object") {
    for (const [k, v] of Object.entries(input.customHeaders)) {
      const name = String(k).trim();
      const value = String(v).trim();
      if (!/^[A-Za-z0-9-]{1,40}$/.test(name)) throw new Error(`Invalid header name: ${name}`);
      if (/authorization|api[-_]?key|token|secret|cookie|set-cookie/i.test(name)) {
        throw new Error(`Header "${name}" looks like a credential — use the API key field instead.`);
      }
      if (/sk-|ghp_|AKIA|Bearer\s/i.test(value)) throw new Error("A credential-looking value was found in custom headers.");
      if (value.length > 500) throw new Error(`Header "${name}" is too long.`);
      customHeaders[name] = value;
    }
  }

  const now = new Date().toISOString();
  return {
    id,
    label,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    chatPath: String(input.chatPath || "/chat/completions").trim() || "/chat/completions",
    modelsPath: input.modelsPath ? String(input.modelsPath).trim() : null,
    auth,
    chatStyle,
    requiresKey: auth !== "none" && input.requiresKey !== false,
    supportsDiscovery: input.supportsDiscovery === true,
    defaultModel: String(input.defaultModel || "").trim(),
    help: String(input.help || "User-configured OpenAI-compatible provider.").slice(0, 300),
    customHeaders: Object.keys(customHeaders).length ? customHeaders : undefined,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs >= 1000 && timeoutMs <= 300000 ? timeoutMs : undefined,
    createdAt: input.createdAt || now,
    updatedAt: now,
  };
}

/**
 * AI configuration backup / restore — secret-free by design.
 * Exports only AIConfig + custom provider descriptors (with secret-looking
 * custom headers stripped). Credentials are NEVER included or imported.
 */
import type { AIConfig } from "./ai-router";
import type { CustomProviderDescriptor } from "./custom-providers";
import { validateCustomProvider } from "./custom-providers";

export interface AIConfigBackup {
  format: "jobpilot-ai-config";
  version: 1;
  exportedAt: string;
  config: AIConfig;
  customProviders: CustomProviderDescriptor[];
  note: string;
}

const SECRET_HEADER = /authorization|api[-_]?key|token|secret|cookie/i;

export function createBackup(config: AIConfig, customProviders: CustomProviderDescriptor[] = []): AIConfigBackup {
  const cfg = JSON.parse(JSON.stringify(config || {}));
  // Strip any secret-looking fields before export. Credentials never belong
  // in a config backup, even if a provider descriptor carried one.
  const scrub = (obj: any) => {
    if (!obj || typeof obj !== "object") return;
    for (const k of Object.keys(obj)) {
      if (/^(apiKey|apiKeys|secret|secrets|credential|credentials|token|accessToken|password)$/i.test(k)) delete obj[k];
      else scrub(obj[k]);
    }
  };
  scrub(cfg);
  const safeCustom = (customProviders || []).map((p) => {
    const copy = validateCustomProvider(p);
    if (copy.customHeaders) {
      copy.customHeaders = Object.fromEntries(
        Object.entries(copy.customHeaders).filter(([k]) => !SECRET_HEADER.test(k))
      );
    }
    return copy;
  });
  return {
    format: "jobpilot-ai-config",
    version: 1,
    exportedAt: new Date().toISOString(),
    config: cfg,
    customProviders: safeCustom,
    note: "API keys and credentials are intentionally excluded. Import restores providers, models, routing and task fallbacks only.",
  };
}

/** Validate + normalize an imported backup. Throws on unsafe/invalid content. */
export function parseBackup(text: string): AIConfigBackup {
  let data: any;
  try { data = JSON.parse(text); }
  catch { throw new Error("Backup is not valid JSON."); }
  if (!data || data.format !== "jobpilot-ai-config" || data.version !== 1) {
    throw new Error("Unsupported backup format.");
  }
  if (!data.config || typeof data.config !== "object") throw new Error("Backup has no configuration.");
  const cfg = data.config;
  if (cfg.version !== 2) throw new Error("Unsupported configuration version.");
  if (typeof cfg.activeProvider !== "string" || !cfg.activeProvider) throw new Error("Backup has no active provider.");
  if (!cfg.providers || typeof cfg.providers !== "object" || Array.isArray(cfg.providers)) throw new Error("Invalid provider map.");
  if (JSON.stringify(cfg).length > 200000) throw new Error("Backup is too large.");

  // Strip any credentials that a malformed backup might contain.
  delete cfg.apiKey; delete cfg.credentials; delete cfg.secret; delete cfg.apiKeys;
  for (const pc of Object.values(cfg.providers) as any[]) {
    if (pc && typeof pc === "object") { delete pc.apiKey; delete pc.credential; delete pc.secret; }
  }
  const custom = Array.isArray(data.customProviders) ? data.customProviders.map((p: any) => validateCustomProvider(p)) : [];
  return { format: "jobpilot-ai-config", version: 1, exportedAt: String(data.exportedAt || ""), config: cfg, customProviders: custom, note: data.note || "" };
}

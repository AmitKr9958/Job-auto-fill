/**
 * AI Configuration Control — additive message handlers for user-controlled
 * provider/model/API-key management. Reuses the existing AI_* config store,
 * credential vault, router and usage records. No second config system.
 */
import {
  getAIConfig, saveAIConfig, getUsage, summarizeUsage,
  TASKS, type Task,
} from "../lib/ai-router";
import {
  PROVIDERS, getProvider, friendlyError, classifyAIError,
} from "../lib/providers";
import {
  CUSTOM_PROVIDERS_KEY, setCustomProviderRegistry, getCustomProviders,
  findCustomProvider, validateCustomProvider, isBuiltinProvider,
  type CustomProviderDescriptor,
} from "../lib/custom-providers";
import { putCredential, deleteCredential, listCredentialMeta, getAllCredentialsForRedaction, redactSecrets } from "../lib/credentials";
import { createBackup, parseBackup } from "../lib/ai-config-backup";

const TYPES = new Set([
  "AI_CUSTOM_PROVIDER_SAVE", "AI_CUSTOM_PROVIDER_REMOVE", "AI_CUSTOM_PROVIDERS",
  "AI_CONFIG_EXPORT", "AI_CONFIG_IMPORT", "AI_TASK_FALLBACK",
  "AI_HEALTH", "AI_SET_KEY_VISIBLE_CHECK",
]);
export function isAIConfigMessage(type: string) { return TYPES.has(type); }

function ok(type: string, data: any) { return { type, success: true, data }; }
function fail(error: string) { return { type: "ERROR", success: false, error }; }
async function redact(text: string) { return redactSecrets(text, await getAllCredentialsForRedaction()); }

/** Load custom provider descriptors from storage into the runtime registry
 * used by providers.getProvider(). Must run at service-worker startup. */
export async function hydrateCustomProviders(): Promise<CustomProviderDescriptor[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get([CUSTOM_PROVIDERS_KEY], (r: any) => {
      const list: CustomProviderDescriptor[] = Array.isArray(r?.[CUSTOM_PROVIDERS_KEY]) ? r[CUSTOM_PROVIDERS_KEY] : [];
      setCustomProviderRegistry(list);
      (globalThis as any).__jobpilotCustomProviders = list;
      resolve(list);
    });
  });
}

function persistCustomProviders(list: CustomProviderDescriptor[]): Promise<void> {
  setCustomProviderRegistry(list);
  (globalThis as any).__jobpilotCustomProviders = list;
  return new Promise((resolve) => chrome.storage.local.set({ [CUSTOM_PROVIDERS_KEY]: list }, resolve));
}

export async function handleAIConfigMessage(message: any, sendResponse: (r: any) => void): Promise<void> {
  try {
    switch (message.type) {
      case "AI_CUSTOM_PROVIDERS":
        return void sendResponse(ok("AI_CUSTOM_PROVIDERS", {
          customProviders: getCustomProviders(),
          builtinIds: PROVIDERS.map((p) => p.id),
        }));

      case "AI_CUSTOM_PROVIDER_SAVE": {
        const provider = validateCustomProvider(message.provider);
        const list = getCustomProviders().filter((p) => p.id !== provider.id);
        list.push(provider);
        await persistCustomProviders(list);
        // Ensure the router has a config entry for the new provider.
        const config = await getAIConfig();
        if (!config.providers[provider.id]) {
          config.providers[provider.id] = {
            id: provider.id, enabled: true, baseUrl: provider.baseUrl,
            selectedModel: provider.defaultModel || "", availableModels: [],
            status: "unconfigured", lastSuccess: null, lastError: null,
          } as any;
          await saveAIConfig(config);
        }
        return void sendResponse(ok("AI_CUSTOM_PROVIDER_SAVED", { provider }));
      }

      case "AI_CUSTOM_PROVIDER_REMOVE": {
        const id = String(message.id || "");
        if (!id) return void sendResponse(fail("Provider id is required."));
        if (isBuiltinProvider(id)) return void sendResponse(fail("Built-in providers cannot be removed. Disable them instead."));
        if (!findCustomProvider(id)) return void sendResponse(fail("Custom provider not found."));
        if (message.confirm !== true) return void sendResponse(fail("Removal requires explicit confirmation."));

        await persistCustomProviders(getCustomProviders().filter((p) => p.id !== id));
        await deleteCredential(id); // only this provider's credential
        const config = await getAIConfig();
        delete config.providers[id];
        if (config.activeProvider === id) config.activeProvider = "ollama";
        if (config.fallbackProvider === id) config.fallbackProvider = null;
        for (const t of TASKS) {
          const v: any = config.taskModels[t];
          if (v && v !== "auto" && v.provider === id) config.taskModels[t] = "auto";
          const f: any = (config as any).taskFallbacks?.[t];
          if (f && f.provider === id) {
            // Delete rather than silently re-point to another model: the spec
            // forbids unannounced model switches.
            delete (config as any).taskFallbacks[t];
          }
        }
        await saveAIConfig(config);
        return void sendResponse(ok("AI_CUSTOM_PROVIDER_REMOVED", { id }));
      }

      case "AI_CONFIG_EXPORT": {
        const config = await getAIConfig();
        const backup = createBackup(config, getCustomProviders());
        return void sendResponse(ok("AI_CONFIG_EXPORTED", backup));
      }

      case "AI_CONFIG_IMPORT": {
        const backup = parseBackup(String(message.backup || ""));
        await saveAIConfig(backup.config);
        await persistCustomProviders(backup.customProviders);
        return void sendResponse(ok("AI_CONFIG_IMPORTED", {
          importedAt: new Date().toISOString(),
          providerCount: Object.keys(backup.config.providers || {}).length,
          customProviderCount: backup.customProviders.length,
          note: "Credentials were not imported — re-enter API keys for any provider that needs one.",
        }));
      }

      case "AI_TASK_FALLBACK": {
        const task = String(message.task || "");
        if (!(TASKS as readonly string[]).includes(task)) return void sendResponse(fail("Unknown AI task."));
        const config = await getAIConfig();
        const value = message.fallback;
        if (value === null || value === "auto" || value === "") {
          delete (config as any).taskFallbacks?.[task];
        } else {
          const provider = String(value.provider || "");
          const model = String(value.model || "");
          if (!provider || !model) return void sendResponse(fail("Fallback needs a provider and model."));
          if (!getProvider(provider)) return void sendResponse(fail("Unknown provider."));
          (config as any).taskFallbacks = (config as any).taskFallbacks || {};
          (config as any).taskFallbacks[task] = { provider, model };
        }
        await saveAIConfig(config);
        return void sendResponse(ok("AI_TASK_FALLBACK_SAVED", { task, fallback: value }));
      }

      case "AI_HEALTH": {
        const records = await getUsage();
        const config = await getAIConfig();
        const creds = await listCredentialMeta();
        const byProvider: Record<string, any> = {};
        for (const r of records as any[]) {
          const p = String(r.provider || "unknown");
          const e = byProvider[p] || { requests: 0, failed: 0, tokens: 0, latencyTotal: 0, lastSuccess: null, lastError: null };
          e.requests++;
          if (r.success) { e.lastSuccess = r.ts; e.latencyTotal += Number(r.latencyMs || 0); }
          else { e.failed++; e.lastError = r.errorKind || "error"; }
          e.tokens += Number(r.totalTokens || 0);
          byProvider[p] = e;
        }
        const providers = Object.keys(config.providers || {}).map((id) => {
          const pc: any = config.providers[id];
          const e = byProvider[id] || { requests: 0, failed: 0, tokens: 0, latencyTotal: 0, lastSuccess: null, lastError: null };
          return {
            id,
            label: getProvider(id)?.label || id,
            enabled: pc?.enabled === true,
            status: pc?.status || "unconfigured",
            lastSuccess: pc?.lastSuccess || e.lastSuccess,
            lastError: pc?.lastError || e.lastError,
            configuredCredential: creds.some((c: any) => c.providerId === id && c.configured),
            requests: e.requests,
            failed: e.failed,
            tokens: e.tokens,
            avgLatencyMs: e.requests ? Math.round(e.latencyTotal / e.requests) : 0,
            estimatedCost: null,
          };
        });
        return void sendResponse(ok("AI_HEALTH", { providers, summary: summarizeUsage(records as any) }));
      }

      default:
        return void sendResponse(fail("Unknown AI configuration message type."));
    }
  } catch (error: any) {
    sendResponse(fail(await redact(error?.message || String(error))));
  }
}

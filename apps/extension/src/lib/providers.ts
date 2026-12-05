/**
 * Provider-independent AI provider registry.
 *
 * Adding a provider requires one descriptor here — no changes to the router,
 * UI, or request pipeline. Credentials are never stored in this module.
 */

export type AuthStyle = "bearer" | "x-api-key" | "query-key" | "none";
export type ChatStyle = "openai" | "anthropic" | "gemini";

export interface ProviderDescriptor {
  id: string;
  label: string;
  baseUrl: string;
  chatPath: string;
  modelsPath: string | null;
  modelsBaseUrl?: string;
  auth: AuthStyle;
  chatStyle: ChatStyle;
  requiresKey: boolean;
  supportsDiscovery: boolean;
  defaultModel: string;
  free?: boolean;
  paid?: boolean;
  help: string;
}

export const PROVIDERS: ProviderDescriptor[] = [
  { id: "ollama", label: "Ollama (local)", baseUrl: "http://127.0.0.1:11434/v1", chatPath: "/chat/completions", modelsPath: "/api/tags", modelsBaseUrl: "http://127.0.0.1:11434", auth: "none", chatStyle: "openai", requiresKey: false, supportsDiscovery: true, defaultModel: "qwen2.5:3b", free: true, paid: false, help: "Local inference (127.0.0.1:11434 / companion / backend gateway)." },
  { id: "gemini", label: "Google Gemini (free tier)", baseUrl: "https://generativelanguage.googleapis.com/v1beta", chatPath: "/models/{model}:generateContent", modelsPath: "/models", auth: "query-key", chatStyle: "gemini", requiresKey: true, supportsDiscovery: true, defaultModel: "gemini-flash-latest", free: true, paid: false, help: "Requires a Google AI Studio API key (free tier available)." },
  { id: "openrouter", label: "OpenRouter (:free models)", baseUrl: "https://openrouter.ai/api/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "google/gemma-4-26b-a4b-it:free", free: true, paid: false, help: "Uses explicit :free models by default; never auto-routes to paid models." },
  { id: "groq", label: "Groq (free developer tier)", baseUrl: "https://api.groq.com/openai/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "openai/gpt-oss-20b", free: true, paid: false, help: "Fast hosted inference within free developer-tier limits." },
  { id: "lmstudio", label: "LM Studio (local)", baseUrl: "http://127.0.0.1:1234/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "none", chatStyle: "openai", requiresKey: false, supportsDiscovery: true, defaultModel: "local-model", free: true, paid: false, help: "Local OpenAI-compatible server." },
  { id: "local", label: "Local OpenAI-compatible", baseUrl: "http://127.0.0.1:8080/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: false, supportsDiscovery: true, defaultModel: "local-model", free: true, paid: false, help: "User-configured local endpoint." },
  { id: "openai", label: "OpenAI (paid)", baseUrl: "https://api.openai.com/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "gpt-4o-mini", free: false, paid: true, help: "Paid API; opt-in only with your own OpenAI key." },
  { id: "anthropic", label: "Anthropic Claude (paid)", baseUrl: "https://api.anthropic.com/v1", chatPath: "/messages", modelsPath: "/models", auth: "x-api-key", chatStyle: "anthropic", requiresKey: true, supportsDiscovery: true, defaultModel: "claude-3-5-sonnet-latest", free: false, paid: true, help: "Paid API; opt-in only with your own Anthropic key." },
  { id: "deepseek", label: "DeepSeek (paid)", baseUrl: "https://api.deepseek.com/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "deepseek-chat", free: false, paid: true, help: "Paid API; opt-in only with your own DeepSeek key." },
  { id: "together", label: "Together AI (paid)", baseUrl: "https://api.together.xyz/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo", free: false, paid: true, help: "Paid API; opt-in only with your own Together key." },
  { id: "fireworks", label: "Fireworks AI (paid)", baseUrl: "https://api.fireworks.ai/inference/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "accounts/fireworks/models/llama-v3p3-70b-instruct", free: false, paid: true, help: "Paid API; opt-in only with your own Fireworks key." },
  { id: "mistral", label: "Mistral AI (paid)", baseUrl: "https://api.mistral.ai/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "mistral-small-latest", free: false, paid: true, help: "Paid API; opt-in only with your own Mistral key." },
  { id: "xai", label: "xAI (paid)", baseUrl: "https://api.x.ai/v1", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "grok-3-mini", free: false, paid: true, help: "Paid API; opt-in only with your own xAI key." },
  { id: "custom", label: "Custom OpenAI-compatible", baseUrl: "", chatPath: "/chat/completions", modelsPath: "/models", auth: "bearer", chatStyle: "openai", requiresKey: true, supportsDiscovery: true, defaultModel: "", free: false, paid: null as any, help: "Provide your own base URL and model ID." },
];

export function getProvider(id: string): ProviderDescriptor | null {
  const builtin = PROVIDERS.find((p) => p.id === id);
  if (builtin) return builtin;
  // User-defined providers are registered at runtime from chrome.storage.local
  // by the background service worker; avoids a circular import at module load.
  const g: any = globalThis;
  const custom: ProviderDescriptor[] | undefined = g.__jobpilotCustomProviders;
  return custom?.find((p) => p.id === id) || null;
}

export function resolveBaseUrl(provider: ProviderDescriptor, override?: string): string {
  return (override || provider.baseUrl || "").replace(/\/+$/, "");
}

/** Normalize a provider's model catalogue into plain model IDs. */
export function normalizeModels(provider: ProviderDescriptor, raw: any): string[] {
  let ids: string[] = [];
  if (provider.id === "ollama" && Array.isArray(raw?.models)) {
    ids = raw.models.map((m: any) => m.name || m.model).filter(Boolean);
  } else if (provider.chatStyle === "gemini" && Array.isArray(raw?.models)) {
    ids = raw.models.map((m: any) => (m.name || "").replace(/^models\//, "")).filter(Boolean);
  } else if (Array.isArray(raw?.data)) {
    ids = raw.data.map((m: any) => m.id || m.name).filter(Boolean);
  } else if (Array.isArray(raw)) {
    ids = raw.map((m: any) => (typeof m === "string" ? m : m.id || m.name)).filter(Boolean);
  }
  return Array.from(new Set(ids)).sort();
}

export type ErrorKind =
  | "invalid_key"
  | "insufficient_credits"
  | "rate_limit"
  | "model_not_found"
  | "cors"
  | "timeout"
  | "invalid_json"
  | "context_limit"
  | "provider_unavailable"
  | "unconfigured"
  | "auth_required"
  | "unknown";

export function classifyAIError(status: number | null, body: string, error?: any, requiresKey = true): ErrorKind {
  const text = (body || error?.message || "").toLowerCase();
  // A 401/403 from a provider that needs no key is an origin/CORS block
  // (e.g. Ollama rejecting an extension origin), not an invalid API key.
  if ((status === 401 || status === 403) && !requiresKey) return "cors";
  if (status === 401 || status === 403 || /invalid api key|unauthorized|authentication/.test(text)) return "invalid_key";
  if (status === 402 || /insufficient (credit|quota|balance)|billing|payment required/.test(text)) return "insufficient_credits";
  if (status === 429 || /rate limit|too many requests/.test(text)) return "rate_limit";
  if (status === 404 || /model .*not found|unknown model/.test(text)) return "model_not_found";
  if (/failed to fetch|networkerror|blocked by cors|access-control-allow-origin/.test(text)) return "cors";
  if (/timeout|timed out|abort/.test(text)) return "timeout";
  if (/context length|context window|token limit|maximum context/.test(text)) return "context_limit";
  if (/invalid json|unexpected token/.test(text)) return "invalid_json";
  if (status === null && /fetch|load failed/.test(text)) return "provider_unavailable";
  if (status && status >= 500) return "provider_unavailable";
  return "unknown";
}

export function isRetryable(kind: ErrorKind): boolean {
  return ["rate_limit", "timeout", "provider_unavailable"].includes(kind);
}

export function friendlyError(kind: ErrorKind, status: number | null): string {
  const map: Record<ErrorKind, string> = {
    invalid_key: "The API key was rejected. Update the key in AI Settings.",
    insufficient_credits: "The provider reports insufficient credits or quota.",
    rate_limit: "Rate limit reached. Wait and retry, or use a fallback model.",
    model_not_found: "The selected model is not available from this provider. Fetch models again.",
    cors: "The request was blocked (CORS). Use the backend gateway or enable local inference explicitly.",
    timeout: "The provider timed out. Retry or switch to a faster model.",
    invalid_json: "The provider returned an invalid response. Retry the request.",
    context_limit: "The prompt exceeds the model's context window. Shorten the input.",
    provider_unavailable: "The provider is unavailable. Check the endpoint or use a fallback.",
    unconfigured: "No AI provider is configured with a valid key and model.",
    auth_required: "Your backend session is missing or expired. Sign in to JobPilot and replace the session token in AI Settings.",
    unknown: `The AI request failed${status ? ` (HTTP ${status})` : ""}. Check AI Settings for details.`,
  };
  return map[kind];
}

export interface ChatRequest {
  provider: ProviderDescriptor;
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}

/** Build a provider-specific request. Kept pure for unit testing. */
export function buildChatRequest(r: ChatRequest): { url: string; init: RequestInit } {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (r.provider.auth === "bearer" && r.apiKey) headers["Authorization"] = `Bearer ${r.apiKey}`;
  if (r.provider.auth === "x-api-key" && r.apiKey) {
    headers["x-api-key"] = r.apiKey;
    headers["anthropic-version"] = "2023-06-01";
  }

  if (r.provider.chatStyle === "anthropic") {
    return {
      url: `${r.baseUrl}${r.provider.chatPath}`,
      init: {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: r.model,
          max_tokens: r.maxTokens,
          system: r.system,
          messages: [{ role: "user", content: r.user }],
        }),
      },
    };
  }

  if (r.provider.chatStyle === "gemini") {
    const key = r.apiKey ? `?key=${encodeURIComponent(r.apiKey)}` : "";
    return {
      url: `${r.baseUrl}${r.provider.chatPath.replace("{model}", encodeURIComponent(r.model))}${key}`,
      init: {
        method: "POST",
        headers,
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${r.system}\n\n${r.user}` }] }],
          generationConfig: { temperature: r.temperature, maxOutputTokens: r.maxTokens },
        }),
      },
    };
  }

  return {
    url: `${r.baseUrl}${r.provider.chatPath}`,
    init: {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: r.model,
        messages: [{ role: "system", content: r.system }, { role: "user", content: r.user }],
        temperature: r.temperature,
        max_tokens: r.maxTokens,
        stream: false,
      }),
    },
  };
}

export function parseChatResponse(style: ChatStyle, data: any): { content: string; usage: any } {
  let content = "";
  if (style === "gemini") {
    content = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
  } else if (style === "anthropic") {
    content = data?.content?.map((c: any) => c.text || "").join("") || "";
  } else {
    content = data?.choices?.[0]?.message?.content || "";
  }
  const u = data?.usage || {};
  const promptTokens = u.prompt_tokens ?? u.input_tokens ?? u.promptTokenCount ?? 0;
  const completionTokens = u.completion_tokens ?? u.output_tokens ?? u.candidatesTokenCount ?? 0;
  return {
    content,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: u.total_tokens ?? promptTokens + completionTokens,
    },
  };
}

export interface DiscoveryResult {
  models: string[];
  status: "connected" | "invalid_key" | "insufficient_credits" | "error";
  message: string;
}

export async function discoverModels(
  provider: ProviderDescriptor,
  config: { baseUrl?: string; apiKey?: string }
): Promise<DiscoveryResult> {
  if (!provider.supportsDiscovery) {
    return { models: [], status: "error", message: "This provider has no model catalogue; enter the model ID manually." };
  }
  const base = resolveBaseUrl(provider, provider.modelsBaseUrl || config.baseUrl);
  const headers: Record<string, string> = { "Accept": "application/json" };
  if (provider.auth === "bearer" && config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`;
  if (provider.auth === "x-api-key" && config.apiKey) {
    headers["x-api-key"] = config.apiKey;
    headers["anthropic-version"] = "2023-06-01";
  }
  const url = provider.auth === "query-key" && config.apiKey
    ? `${base}${provider.modelsPath}?key=${encodeURIComponent(config.apiKey)}`
    : `${base}${provider.modelsPath}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);
    const text = await response.text();
    if (!response.ok) {
      const kind = classifyAIError(response.status, text, undefined, provider.requiresKey);
      return {
        models: [],
        status: kind === "invalid_key" ? "invalid_key" : kind === "insufficient_credits" ? "insufficient_credits" : "error",
        message: friendlyError(kind, response.status),
      };
    }
    const models = normalizeModels(provider, JSON.parse(text));
    return {
      models,
      status: "connected",
      message: models.length ? `${models.length} models available` : "Connected, but no models were returned — enter a model ID manually.",
    };
  } catch (error: any) {
    const kind = classifyAIError(null, "", error);
    return { models: [], status: "error", message: friendlyError(kind, null) };
  }
}

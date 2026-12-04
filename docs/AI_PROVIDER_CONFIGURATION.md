# AI provider configuration

## Policy

1. **Local Ollama is the default and primary provider.**
2. A hosted provider is used only when an operator explicitly sets its URL,
   model and key in the backend environment.
3. JobPilot never switches to a paid model or a new provider automatically.
4. Provider keys are never returned to the browser, extension, logs or reports.
5. Resume text is not sent to a hosted provider unless that provider is the
   explicitly configured active provider and the user triggers an AI action.

## Environment variables

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `ollama`, `groq`, `openrouter`, `gemini`, or another label |
| `AI_BASE_URL` | OpenAI-compatible base URL (no key in the URL) |
| `AI_MODEL` | Active model id |
| `AI_API_KEY` | Server-side key; blank for local Ollama |
| `AI_TIMEOUT_SECONDS` | Request timeout; 300 local, 60–90 hosted |
| `AI_FALLBACK_MODE` | `template` or `none` |
| `AI_THINKING` | Disable Ollama thinking output by default |
| `AI_REASONING_AS_CONTENT` | Opt-in to accept reasoning-only content (default false) |
| `AI_LOG_CONTENT` | Persist prompt/response text (default false) |
| `AI_ALLOWED_MODELS` | Comma-separated server allowlist |
| `AI_PROXY_ALLOWED_HOSTS` | Comma-separated upstream host allowlist |

The AI proxy reads its destination only from the backend environment. A request
cannot supply a URL, headers or credentials.

## Provider registry

The backend exposes metadata at `GET /api/v1/ai/providers` and status at
`GET /api/v1/ai/status`. Registry entries are descriptive; availability and
terms must be rechecked before enabling.

| Provider | Kind | Key | Free tier | Notes |
|---|---|---|---|---|
| Ollama | local | no | yes | Default; data stays on the machine |
| Groq | hosted | yes | developer/free allowance | OpenAI-compatible endpoint |
| OpenRouter | hosted | yes | only explicitly free model variants | Never route to a paid model |
| Gemini API | hosted | yes | eligible free-tier models only | Regional availability and data-use terms vary |

Official documentation:

- <https://ollama.com/>
- <https://console.groq.com/docs/overview>
- <https://openrouter.ai/collections/free-models/>
- <https://ai.google.dev/gemini-api/docs/pricing>

Free tiers change without notice. A provider marked “free” in the registry is
not a guarantee. Re-verify limits and data-retention terms before enabling one.

## Example: local Ollama

```dotenv
AI_PROVIDER=ollama
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL=qwen2.5:3b
AI_API_KEY=
AI_TIMEOUT_SECONDS=300
AI_ALLOWED_MODELS=qwen2.5:3b
AI_PROXY_ALLOWED_HOSTS=127.0.0.1,localhost,::1
```

## Example: a hosted free tier (operator action)

Use the provider dashboard to create a key. Store it only in Render’s
environment (or the local `.env`, which is git-ignored). Example shape:

```dotenv
AI_PROVIDER=groq
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=<a model currently available on the free allowance>
AI_API_KEY=<set in the hosting dashboard, never in git>
AI_TIMEOUT_SECONDS=90
AI_ALLOWED_MODELS=<same model>
AI_PROXY_ALLOWED_HOSTS=api.groq.com
```

After changing environment variables, redeploy/restart the backend and call:

```text
GET  /api/v1/ai/status
POST /api/v1/ai/test   {"prompt":"Reply PONG"}
```

A 503/502 is a real failure. It must not be reported as a working AI integration.

## Fallback behavior

- If the provider is unreachable or returns empty content, generation routes
  return deterministic template text when `AI_FALLBACK_MODE=template`. The
  response says `provider="template"`; the UI displays that.
- If `AI_FALLBACK_MODE=none`, the route returns an error instead.
- A hosted fallback is never tried implicitly. There is no paid fallback.

## Privacy

Local Ollama: prompts do not leave the computer.

Hosted provider: prompts leave the computer and are processed by that provider.
The UI labels the active provider as local or hosted. Do not configure a hosted
provider for a user who has not consented to sending resume data off-device.

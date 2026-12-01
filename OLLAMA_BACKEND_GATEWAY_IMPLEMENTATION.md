# Ollama backend gateway implementation notes

## What changed

- The proxy uses FastAPI's shared `get_current_user` dependency. Missing, malformed, expired, refresh-type, deleted, or inactive-user tokens are rejected before model access.
- Chat requests are schema-validated, limited to 64 KiB, 40 messages, 16,000 characters per message, and 8,192 output tokens. Streaming is explicitly rejected for now (`stream: false` only).
- The client cannot supply an upstream URL, headers, or provider credentials. The upstream is exclusively `AI_BASE_URL` from backend configuration.
- The upstream hostname must exactly match an entry in `AI_PROXY_ALLOWED_HOSTS`. The default permits only `127.0.0.1`, `localhost`, and `::1`.
- Model IDs must be in `AI_MODEL` or the comma-separated `AI_ALLOWED_MODELS` backend allowlist.
- `/api/v1/ai/models` uses the same JWT and upstream-host checks and returns only server-allowlisted installed models.
- Upstream errors are sanitized; request content, tokens, and upstream response bodies are not included in logs.
- The extension's active AI router and its legacy Ollama call path now use the authenticated backend gateway. Other providers retain their existing direct provider routes.
- The extension AI Settings page stores the backend URL in local extension storage and stores the JWT using the existing AES-GCM credential vault under the `backend_session` key. The URL UI requires HTTPS for remote backends; plain HTTP is accepted only for localhost.

## Backend environment configuration

Example for local development:

```dotenv
AI_PROVIDER=ollama
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL=gemma4:12b
AI_ALLOWED_MODELS=gemma4:12b,llama3.2:3b
AI_PROXY_ALLOWED_HOSTS=127.0.0.1,localhost,::1
```

Only list models actually installed in the configured Ollama instance. If Ollama runs on a different host/container, add that exact hostname to `AI_PROXY_ALLOWED_HOSTS` and configure `AI_BASE_URL` accordingly. Do not use a broad wildcard or accept client-provided URLs.

## Extension setup

1. Start the backend and Ollama.
2. Sign in to the backend using `POST /api/v1/auth/login` (form fields `username` and `password`).
3. Copy the returned `access_token` value locally; do not share it in chat, tickets, logs, or source control.
4. Open the extension's AI Settings page.
5. In **Backend gateway — required for Ollama**, set the backend URL (usually `http://localhost:8000`) and paste the access token. Save.
6. Select Ollama, fetch models, save a server-allowlisted model, and use **Test connection**.

Access tokens expire according to `ACCESS_TOKEN_EXPIRE_MINUTES` (default 30 minutes). Replace the token after expiry. The current extension settings flow does not implement automatic refresh-token rotation.

## Verification status and limitations

A focused backend test module was added at `backend/app/tests/test_ai_proxy.py`, and GitHub Actions runs it with the existing authentication tests. **Run 46622239460 passed:** 34 tests passed (proxy security/contract plus existing authentication tests). The same run's Chrome extension TypeScript/build job also passed. The proxy tests use a mocked Ollama service for deterministic contract tests; they do not prove real model generation.

Real Ollama generation, PostgreSQL integration, Chrome extension UI interaction, and full Chrome E2E remain unverified here. Streaming is intentionally unsupported rather than silently emulated. This work does not establish overall production readiness.
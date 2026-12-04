# Local Ollama setup

Ollama is the default AI provider. Prompts stay on the computer.

## Install and pull a model

```powershell
ollama --version
ollama pull qwen2.5:3b
ollama list
```

`qwen2.5:3b` is the audited default for this project: about 1.9 GB on disk and
usable on a 2-core / 12 GB laptop. It is not a thinking model, so it does not
consume the output budget on hidden reasoning.

## Verify the API

Native endpoint:

```powershell
Invoke-RestMethod http://127.0.0.1:11434/api/chat `
  -Method Post -ContentType application/json `
  -Body '{"model":"qwen2.5:3b","messages":[{"role":"user","content":"Reply PONG"}],"stream":false,"think":false}'
```

OpenAI-compatible endpoint used by the backend:

```powershell
Invoke-RestMethod http://127.0.0.1:11434/v1/chat/completions `
  -Method Post -ContentType application/json `
  -Body '{"model":"qwen2.5:3b","messages":[{"role":"user","content":"Reply PONG"}],"max_tokens":32}'
```

A real test through the application:

```powershell
$env:RUN_AI_LIVE="1"
cd backend
.\.venv\Scripts\python.exe -m pytest app/tests/test_ai_live.py -q -s
```

## Configure the backend

```dotenv
AI_PROVIDER=ollama
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL=qwen2.5:3b
AI_TIMEOUT_SECONDS=300
AI_THINKING=false
AI_LOG_CONTENT=false
AI_PROXY_ALLOWED_HOSTS=127.0.0.1,localhost,::1
AI_ALLOWED_MODELS=qwen2.5:3b
```

`AI_TIMEOUT_SECONDS=300` accommodates a cold model load. Warm inference was
measured at roughly 3 seconds for a short prompt; the first request in the
audited run took about 77–89 seconds.

## Security

- Keep Ollama bound to `127.0.0.1` (the default).
- Never expose `11434` through a public reverse proxy.
- Do not use `OLLAMA_ORIGINS=*`. If a browser extension must call Ollama
  directly, allow only the exact extension origin; the recommended architecture
  is to call the authenticated backend AI proxy instead.
- The Render backend cannot reach `127.0.0.1` on your home computer. A hosted
  backend needs a hosted provider or a separately secured tunnel; do not set a
  Render environment variable to your localhost.
- Resume text is sent only to the configured provider. Hosted providers are
  opt-in and displayed in the UI.

## Troubleshooting

| Symptom | Meaning | Action |
|---|---|---|
| `provider unavailable` in AI settings | Ollama not running or wrong base URL | run `ollama serve`; check `AI_BASE_URL` |
| model listed but `model_available=false` | model name mismatch | `ollama list`; set `AI_MODEL` exactly |
| first request times out | cold model load | warm it once; keep timeout at 300s locally |
| empty response | thinking model consumed budget | set `AI_THINKING=false`; prefer a non-thinking model |
| browser CORS error calling Ollama directly | origin not allowed | route through the backend proxy; do not wildcard CORS |
| high RAM / swap | model too large | use `qwen2.5:3b`; benchmark before pulling larger models |

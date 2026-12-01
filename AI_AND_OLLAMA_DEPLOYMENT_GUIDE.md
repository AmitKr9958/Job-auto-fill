# AI_AND_OLLAMA_DEPLOYMENT_GUIDE.md

## JobPilot Pro — AI and Ollama Deployment Guide

> Practical guide for configuring AI and Ollama in production deployments.

---

## 1. The Two Deployment Models

This is the single most important architectural decision to make correctly.

```
┌──────────────────────┐                          ┌──────────────────────┐
│   Chrome Extension   │                          │   Chrome Extension   │
└──────────┬───────────┘                          └──────────┬───────────┘
           │                                                │
           ▼                                                ▼
┌──────────────────────┐      HTTPS API      ┌──────────────────────┐
│   Cloud Backend      │ ◄───────────────── │   Cloud Backend      │
│   (Vercel/Render)    │                    │   (Vercel/Render)    │
└──────────┬───────────┘                    └──────────┬───────────┘
           │                                                │
           ▼                                                ▼
┌──────────────────────┐                          ┌──────────────────────┐
│   Local Ollama       │                          │   Remote AI Provider │
│   (localhost:11434)  │                          │   (API key required) │
└──────────────────────┘                          └──────────────────────┘
```

> **Key insight:** A cloud-hosted backend **cannot** access `localhost` on the user's computer. These are mutually exclusive paths.

---

## 2. Model Architecture

### 2.1 User-Configurable Provider

The user chooses their AI provider at runtime:

| Provider | Access Method | Requires API Key? |
|----------|--------------|-------------------|
| **Local Ollama** | User runs Ollama on their machine, backend connects via local network | No (free) |
| **Cloud AI Provider** | User provides API key, stored in user profile (encrypted) | Yes |

### 2.2 Backend AI Proxy

The backend exposes an AI proxy endpoint that:
1. Validates the requesting user's token
2. Reads the user's configured provider
3. Routes the request to the configured AI endpoint
4. Returns the response

**This means:**
- The extension never talks to Ollama directly
- The extension talks to the deployed backend
- The backend talks to Ollama (or a cloud provider)
- No credentials are exposed to the extension

---

## 3. Local Ollama Deployment

### 3.1 Requirements

- User runs Ollama on their local machine
- Ollama is accessible from the cloud backend (requires port forwarding or VPN)
- Ollama has a compatible model installed

### 3.2 Model Recommendation

| Model | Size | VRAM Required | Recommended For |
|-------|------|---------------|-----------------|
| `gemma4:12b` | ~8 GB | 8 GB VRAM | Best quality (recommended) |
| `llama3.1:8b` | ~5 GB | 5 GB VRAM | Good balance |
| `mistral:7b` | ~4 GB | 4 GB VRAM | Lightweight |

### 3.3 Setup Instructions

```bash
# 1. Install Ollama
curl -fsSL https://ollama.ai/install.sh | sh

# 2. Pull the model
ollama pull gemma4:12b

# 3. Start Ollama server
ollama serve

# 4. Verify
curl http://localhost:11434/api/tags
```

### 3.4 Cloud Backend Cannot Reach Local Ollama

If the backend is deployed on Render/Vercel, it **cannot** reach `localhost:11434` on the user's machine.

**Workaround options:**
1. Use a cloud AI provider (requires API key)
2. Use a reverse proxy/VPN (complex, out of scope for free tier)
3. Send AI requests directly from the extension (defeats the purpose of cloud hosting)

---

## 4. Cloud AI Provider Deployment

### 4.1 Supported Providers

| Provider | Configuration |
|----------|--------------|
| **OpenAI** | API key, base URL `https://api.openai.com/v1` |
| **Anthropic** | API key, base URL `https://api.anthropic.com/v1` |
| **Ollama Remote** | Hosted Ollama instance (e.g., `https://ollama.localhost`) |

### 4.2 Configuration

The user configures their cloud provider in their profile:

```json
{
  "ai_provider": "openai",
  "ai_api_key": "sk-...",
  "ai_base_url": "https://api.openai.com/v1",
  "ai_model": "gpt-4o-mini"
}
```

### 4.3 Security Requirements

| Requirement | Implementation |
|-------------|----------------|
| No plaintext storage | AES-256-GCM encryption at rest |
| No exposure in logs | Redact API keys in all log output |
| Key rotation | User can update their key at any time |
| Key revocation | Backend blocks API calls with invalid key |

---

## 5. AI Proxy Endpoint

The backend exposes the AI proxy endpoint:

```python
@router.post("/ai/proxy")
async def ai_proxy(payload: AIPayload, current: dict = Depends(get_current_user)):
    # 1. Validate user
    user = db.query(User).filter_by(id=current["user"].id).first()

    # 2. Get user's configured provider
    ai_settings = user.ai_config  # Stored in encrypted form

    # 3. Route request based on provider
    if ai_settings.provider == "ollama":
        return await _ollama_proxy(payload, ai_settings)
    elif ai_settings.provider == "openai":
        return await _openai_proxy(payload, ai_settings)
    else:
        raise HTTPException(status_code=400, detail="Invalid AI provider")
```

### 5.1 Request Flow

```
Extension → HTTPS POST /ai/proxy (authenticated)
  → Backend validates user
  → Backend reads encrypted AI config
  → Backend routes to Ollama or cloud provider
  → Response returned to extension
```

---

## 6. FAIlback Mode

When no AI provider is configured or unavailable:

| Fallback Mode | Behavior |
|--------------|----------|
| `template` | Return pre-defined templates for match scores, job alerts, etc. |
| `mock` | Return mock data for testing |
| `disabled` | Return error to user |

### 6.1 Template Content

```python
TEMPLATES = {
    "job_match_score": {
        "title": "Job Match Analysis",
        "sections": [
            "Job title: {job_title}",
            "Company: {company}",
            "Location: {location}",
            "Match score: {score} (template-based, AI not available)",
            "Key matching skills: {skills}"
        ]
    },
    "job_alert": {
        "title": "New Job Alert",
        "body": "A new job matching your profile has been found."
    }
}
```

---

## 7. Security Considerations

### 7.1 API Key Protection

| Storage Location | Protection |
|-----------------|------------|
| Backend database | AES-256-GCM encrypted |
| Browser storage | Not stored (only encrypted reference) |
| Logs | Redacted |
| GitHub | Never committed |

### 7.2 AI Proxy Security

| Security Control | Implementation |
|-----------------|----------------|
| SSRF prevention | `AI_PROXY_ALLOWED_HOSTS` whitelist |
| Rate limiting | Per-user throttle |
| Token validation | JWT required |
| Password hashing | Bcrypt (or similar) |
| Provider validation | User-configured, not client-set |

### 7.3 No Direct Ollama Exposure

Do not expose Ollama ports publicly. The backend manages all AI provider communication.

---

## 8. AI Provider Configuration Checklist

- [ ] User configured provider in profile
- [ ] Local Ollama: model installed and running
- [ ] Cloud provider: API key set and tested
- [ ] API keys encrypted at rest
- [ ] No plain-text storage in browser
- [ ] Logging shows no secrets
- [ ] AI features show clear message when unavailable
- [ ] Fallback templates ready

---

## 9. Testing AI Integration

### 9.1 Local Test (Ollama)

```bash
# 1. Start Ollama
ollama serve

# 2. Start backend
uvicorn app.main:app --reload

# 3. Send test request
curl -X POST http://localhost:8000/api/v1/ai/proxy \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query": "Hello"}'
```

### 9.2 Cloud Test

```bash
# 1. Configure cloud provider in user profile
# 2. Send test request
curl -X POST https://jobpilot.onrender.com/api/v1/ai/proxy \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query": "Hello"}'
```

### 9.3 Verification

- [ ] Request reaches AI provider
- [ ] Response received within timeout
- [ ] Response rendered correctly
- [ ] Provider failures don't break normal workflows
- [ ] No secrets in logs

---

## 10. Cost Summary

| Provider | Cost |
|----------|------|
| Local Ollama | $0 (free) |
| OpenAI | Variable (pay-per-use) |
| Anthropic | Variable (pay-per-use) |
| **Total (with local Ollama)** | **$0** |

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*

# AI JobPilot Pro — Docs

Architecture, database schema, API contract, and all deployment/development guides for **AI JobPilot Pro**.

| Document | Description |
|---|---|
| [architecture.md](architecture.md) | System architecture + design decisions + data flow |
| [architecture.html](architecture.html) | Architecture diagram (self-contained SVG) |
| [database-schema.html](database-schema.html) | ER diagram (self-contained SVG) |
| [monorepo.md](monorepo.md) | Monorepo layout + module boundaries |
| [roadmap.md](roadmap.md) | Phased implementation roadmap |
| [risks.md](risks.md) | Risks + external service dependencies |
| [feature-checklist.md](feature-checklist.md) | Feature-wise acceptance checklist |
| [api-documentation.md](api-documentation.md) | REST API contract + endpoints |
| [deployment-guide.md](deployment-guide.md) | Docker, compose, CI/CD, backups, observability |
| [installation-guide.md](installation-guide.md) | Local dev setup |
| [user-guide.md](user-guide.md) | User-facing walkthrough |
| [extension-guide.md](extension-guide.md) | Chrome extension dev + packaging |

---

## Quick Start (live)

```bash
# 1. Backend
cd apps/backend
python -m venv .venv
.venv\Scripts\activate        # or source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000

# 2. Web dashboard
cd ../web
npm install && cp .env.example .env.local
npm run dev

# 3. Extension (load dist/ from apps/extension)
cd ../extension
npm install && npm run dev
```

Open `http://localhost:8000/docs` (API) and `http://localhost:3000` (dashboard).

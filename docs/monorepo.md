# AI JobPilot Pro — Monorepo Structure

```
jobpilot-pro/
├── apps/                                    # Independent deployable apps
│   ├── web/                                 # Next.js dashboard
│   │   ├── src/
│   │   │   ├── app/                         # Next.js App Router pages
│   │   │   ├── components/                  # shadcn/ui + feature components
│   │   │   ├── lib/                         # API client, DB client, helpers
│   │   │   ├── hooks/                       # React hooks
│   │   │   └── styles/                      # Tailwind + globals
│   │   ├── public/
│   │   ├── package.json
│   │   └── next.config.js
│   ├── extension/                           # Chrome MV3 extension
│   │   ├── src/
│   │   │   ├── background/                  # service worker
│   │   │   ├── content/                     # content scripts
│   │   │   ├── popup/                       # popup UI
│   │   │   ├── side_panel/                  # side panel UI
│   │   │   ├── components/                  # shared UI
│   │   │   ├── lib/                         # messaging, ai-client, prefs
│   │   │   └── manifest.json
│   │   ├── package.json
│   │   └── vite.config.ts
│   ├── admin/                               # Admin dashboard (separate)
│   │   └── ...
│   └── backend/                             # FastAPI backend (dev + prod API)
│       ├── app/
│       │   ├── main.py                      # app entry, lifespan
│       │   ├── config.py                    # pydantic-settings
│       │   ├── core/                        # security, deps, exceptions, logging
│       │   ├── db/                          # session, base, engine, seed
│       │   ├── api/                         # routers (auth, users, jobs, apps, resumes, ai, ...)
│       │   ├── services/                    # domain logic (job-discovery, resume-engine,
│       │   │                                  #   matching-engine, autofill-engine,
│       │   │                                  #   automation-engine, notification-engine,
│       │   │                                  #   analytics-engine)
│       │   ├── schemas/                     # Pydantic schemas
│       │   ├── models/                      # SQLAlchemy models
│       │   └── migrations/                  # Alembic migrations
│       ├── tests/
│       ├── requirements.txt
│       ├── pyproject.toml
│       └── .env.example
│
├── packages/                                # Shared, zero-dependency-publishable
│   ├── shared-types/                        # TypeScript types shared by web + extension + backend
│   ├── api-client/                          # Generated/ hand-rolled API client
│   ├── ui/                                  # Design tokens + shared components (if desired)
│   ├── validation/                          # Zod/Zod-like schemas for DTOs
│   └── config/                              # Shared eslint/tsconfig/workspace tooling
│
├── infrastructure/                          # Docker, compose, infra-as-code
│   ├── docker/
│   │   ├── backend.Dockerfile
│   │   ├── web.Dockerfile
│   │   └── extension.Dockerfile
│   ├── database/                            # Postgres init scripts, seeds
│   ├── migrations/                          # DB migrations (shared)
│   ├── deployment/                          # k8s / cloud manifests
│   ├── docker-compose.yml
│   └── .env.example
│
├── docs/                                    # Architecture, schema, API, guides
├── scripts/                                 # Seed, migrate, update, utility scripts
├── tests/                                   # Shared test helpers / fixtures
├── .env.example
├── .gitignore
├── README.md
└── package.json                             # Root workspace (Turborepo / npm workspaces)
```

## Key Module Boundaries

| Module | Boundary rule |
|---|---|
| `apps/web` | Never imports backend internals; only `api-client` + `shared-types` |
| `apps/extension` | Same boundary; sends messages to `backend.api`; never stores secrets |
| `apps/backend` | Import domain logic from `services/`; no direct extension/frontend coupling |
| `packages/shared-types` | Runtime-free TS types shared across all apps |
| `packages/validation` | Zod schemas → DTOs only (mutate no business logic) |

## Repo Hygiene

- No secrets committed (`.env*`, `*.key`, tokens) — verified by CI.
- Migrations are versioned and runnable by `alembic`.
- Tests run per app (`cd apps/backend && pytest`, `cd apps/web && npx next test`).

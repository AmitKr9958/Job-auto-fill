# Rollback

## Application

### Render

1. Open the service’s **Deploys** page.
2. Select the last known-good deploy.
3. Choose **Redeploy** / **Rollback**.
4. Verify `/api/v1/health` and `/api/v1/version` commit.
5. Re-run a registration/login and jobs request.

Do not force-push or delete the branch. A rollback is a new deploy of an older
commit.

### Vercel

1. Open the project’s **Deployments**.
2. Select the last production deployment that passed acceptance.
3. Promote it / assign the production domain.
4. Verify `/login` and one authenticated API request.

## Database

The hardening revisions are data-additive except for the two uniqueness
corrections. A downgrade that removes the pair uniqueness would delete or
reject multi-user rows, so the migration downgrade is deliberately guarded:

```bash
# Never run casually.
ALLOW_DESTRUCTIVE_DOWNGRADE=1 alembic downgrade -1
```

Recommended recovery instead of downgrade:

1. Restore a Neon branch/backup taken before the migration.
2. Point `DATABASE_URL` at the restored branch.
3. Redeploy the known-good application commit.
4. Verify counts and the `alembic_version` revision.

Before any production migration: take a Neon branch or `pg_dump` backup and
record its identifier. Do not drop or recreate the database.

## AI provider

Set the environment back to the last known-good configuration, redeploy, then
call:

```text
GET /api/v1/ai/status
POST /api/v1/ai/test
```

If local Ollama is unavailable, generation falls back to template text (when
`AI_FALLBACK_MODE=template`) and reports `provider=template`; this is not the
same as successful AI generation.

## Extension

Keep the previous `dist` folder or a packaged ZIP. In `chrome://extensions`,
remove the unpacked extension and load the previous build. The extension never
auto-submits, so a rollback cannot leave a queued submission running.

## Evidence to record

- Previous commit and deploy id.
- Current migration revision and backup branch id.
- Health/version response after rollback.
- Any data reconciliation performed.

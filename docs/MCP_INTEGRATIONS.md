# MCP and tool integrations

## Status at audit time

The audit used direct, verified tools rather than pretending an MCP server was
connected. This is the honest status of the DSH profile at the time of the run.

| Integration | Official source | Status | What was actually used |
|---|---|---|---|
| GitHub MCP | github/github-mcp-server | **Not installed** | Public GitHub REST API (`api.github.com`) and `git ls-remote`/`git fetch`. No GitHub token was available; `gh` on PATH is an unrelated npm package and crashes. |
| Vercel integration/MCP | vercel.com/docs | **Not installed / blocked** | No Vercel CLI login, token, or `.vercel` project link. `jobpilot-pro.vercel.app` was discovered to be a different app. |
| Render MCP | mcp.render.com/mcp | **Not installed / blocked** | No Render API key/OAuth. Staging health was verified over HTTPS. |
| Neon integration/MCP | neon.com/docs | **Not installed / blocked** | No Neon token/OAuth. Local PostgreSQL and a disposable migration database were used. |
| Playwright MCP | playwright.dev/docs/getting-started-mcp | **Not installed** | Playwright 1.65.1 Node API was used directly for the 14-step Chrome E2E. |
| Chrome DevTools MCP | ChromeDevTools/chrome-devtools-mcp | **Not installed** | Chrome DevTools Protocol over `--remote-debugging-port` was used directly to drive Chrome, inspect targets and run the extension suite. |
| Context7 MCP | mcp.context7.com/mcp | **Not installed** | Documentation was checked against installed versions and official pages fetched during the audit. |

No unknown package, install script, or third-party MCP server was executed. No
filesystem MCP was given access to the whole computer.

## Why the four account integrations were not installed

They require an OAuth grant or a token tied to the owner’s GitHub, Vercel,
Render and Neon accounts. Those credentials were not present in the environment,
and the audit rules forbid asking for a secret in chat. Installing them without
authorization would be a false claim.

## Exact owner steps to enable them

### GitHub

1. Create a fine-grained PAT for `AmitKr9958/Job-auto-fill` only:
   Contents read/write, Pull requests read/write, Actions read, Checks read.
2. Store it in the DSH credential store or the MCP server’s secure configuration.
3. Configure the official GitHub MCP server with that credential.
4. Verify a read-only call (repository metadata) before any write.

### Vercel

1. Sign in to the team `team_8FwZlJizSj5Nt1XjVsKGOncY`.
2. Authorize the official Vercel integration/MCP via OAuth, or create a scoped
   token in account settings.
3. Confirm whether a project for this repository exists. The existing
   `jobpilot-pro.vercel.app` is not it.
4. Import `AmitKr9958/Job-auto-fill`, root `frontend`, Next.js, Node 22.
5. Add only `NEXT_PUBLIC_API_URL` as a public variable.
6. Deploy a preview and record its URL before promotion.

### Render

1. Sign in to workspace `tea-daaqqie7bikc73flqap0`.
2. Authorize the Render MCP/OAuth (`https://mcp.render.com/mcp`).
3. Confirm service `srv-dc9ea4rm8hqs7394h6gg` tracks
   `feature/production-hardening` and has auto-deploy enabled.
4. Verify the environment variable **names** and that no value is localhost.
5. Do not create a second production service.

### Neon

1. Sign in to the Neon account that owns project `winter-night-83891124`.
2. Authorize the Neon integration/MCP.
3. Identify which branch is staging and which is production.
4. Verify the current Alembic revision and create a backup branch before any
   migration.
5. Use least-privilege credentials.

## Safe local MCP additions (optional)

If desired later, add these as configuration-only DSH MCP bundles:

- **Playwright MCP**: `npx @playwright/mcp@latest` (stdio), restricted to the
  project; useful for future scripted UI checks.
- **Chrome DevTools MCP**: `npx -y chrome-devtools-mcp@latest`, using a dedicated
  test profile, never the user’s daily browser profile.
- **Context7 MCP**: `https://mcp.context7.com/mcp` (streamable HTTP), for current
  library documentation.

Pin versions and review the package before installation. Do not grant
filesystem access outside this repository.

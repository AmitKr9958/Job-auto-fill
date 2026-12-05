# MCP and Tool Integrations — JobPilot Pro

**Verified on:** 2026-12-05
**Environment:** Google Antigravity Agent on Windows (`C:\Users\amitk\jobpilot-pro`)
**Config inspected:** `C:\Users\amitk\.gemini\config\mcp_config.json` (currently empty, 0 bytes); `.agents/mcp_config.json` (not present in workspace)

## Integration Matrix

| Integration | Official Source | Antigravity Marketplace / MCP Status | What Was Verified & Used Instead |
|---|---|---|---|
| **GitHub MCP** | `github/github-mcp-server` | **Not configured** (no GitHub PAT in environment; `gh` on PATH is an unrelated npm package `gh@2.8.9`) | `git` CLI + public GitHub REST API (`https://api.github.com/repos/AmitKr9958/Job-auto-fill`, actions/runs, pulls) |
| **Vercel** | `vercel.com/docs` | **Available in Marketplace** (`antigravity-plugins-partners/plugin/vercel-plugin`), **not installed / no token** | No `.vercel` link or `VERCEL_TOKEN`; probed `jobpilot-pro.vercel.app` and confirmed it belongs to a different Next.js app (`safeintel.net`) |
| **Render MCP** | `render.com/docs/mcp-server` | **Not installed / no API key** | Direct HTTPS verification of `https://jobpilot-pro-api-staging.onrender.com/api/v1/health` and `/api/v1/version` (`srv-dc9ea4rm8hqs7394h6gg`) |
| **Neon** | `neon.com/docs` | **Not installed / no API key** | Staging DB writes verified indirectly via Render `/api/v1/health`; full Postgres 17 integration & migration tests executed locally |
| **Playwright MCP** | `playwright.dev/docs/getting-started-mcp` | **Not configured in `mcp_config.json`** | Local Playwright Node API + Antigravity built-in **Browser Subagent** for live Chrome verification |
| **Chrome DevTools MCP** | `ChromeDevTools/chrome-devtools-mcp` | **Available in Marketplace** (`antigravity-plugins-official/plugin/chrome-devtools-plugin`), **not installed** | Chrome CDP (`--remote-debugging-port`) + Antigravity built-in **Browser Subagent** |
| **Context7 MCP** | `context7.com/docs/installation` | **Available in Marketplace** (`antigravity-plugins-partners/plugin/context7`), **not installed** | Direct web search (`search_web`) against official docs + installed package versions |

## Permission & Safety Notes

1. `C:\Users\amitk\.gemini\config\mcp_config.json` was **not overwritten**; no unverified third-party MCP servers were added.
2. No plugin accounts are currently signed in (`list_plugin_accounts`: none).
3. Account-backed MCP integrations (GitHub PAT, Vercel OAuth, Render OAuth, Neon OAuth) require owner authorization in the Antigravity Plugins Manager or secure MCP config — never via chat secrets.

## Recommended Marketplace Plugins (User-Installable via Card)

- `antigravity-plugins-partners/plugin/vercel-plugin` — Official Vercel MCP & skills for creating/linking the frontend project under `team_8FwZlJizSj5Nt1XjVsKGOncY`.
- `antigravity-plugins-official/plugin/chrome-devtools-plugin` — Official Chrome DevTools MCP for live browser debugging.
- `antigravity-plugins-partners/plugin/context7` — Up-to-date library docs (Next.js 16, FastAPI, Pydantic 2, SQLAlchemy 2, MV3).

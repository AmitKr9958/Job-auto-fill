# Security

## Controls implemented

### Authentication

- bcrypt password hashing via passlib.
- HS256 JWT with a required 32+ character secret; access tokens are short-lived
  and include `iat`, `nbf`, `jti`, `sub` and `type`.
- Login failure throttle: 8 failures per 5 minutes per email+IP; the counter is
  in-process and should move to Redis if the service is scaled.
- Refresh token rotation returns 501 rather than accepting an unrevocable
  stateless token.
- Login updates `login_at`/`login_count`; inactive users are rejected.
- There is no public user-list endpoint; cross-account resource access returns
  404.

### Authorization

- Jobs and applications are scoped to the authenticated user where ownership
  exists.
- Global job writes require an admin role.
- Scheduled-job deletion, automation logs, screening answers and application
  events verify ownership.
- Human confirmation is required before a submission is recorded.

### Input and files

- Pydantic validation with bounded lengths and strict literals for statuses and
  chat requests.
- Upload limit 10 MB; extension + magic-byte validation; DOCX zip structure
  check; path traversal prevented by UUID filenames and a resolved user root.
- AI proxy body limit 64 KB, max 40 messages and 16k characters per message.
- SQLAlchemy parameterized queries throughout; no raw string interpolation with
  user input.

### Web and CORS

- Explicit origin allowlist; wildcard CORS is refused in production.
- Credentials enabled only with explicit origins.
- Backend: `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy`, HSTS in production and
  `Cache-Control: no-store` for auth/user responses.
- Frontend: Next.js `headers()` emits HSTS, `nosniff`, `DENY`, a restrictive
  `Permissions-Policy` and a CSP whose `connect-src` is derived from the
  configured API origin. `script-src` still needs `'unsafe-inline'` because
  Next.js emits inline hydration bootstraps; a nonce-based CSP is the next
  hardening step.

### Secrets and data

- `.env`, keys, databases, browser profiles and runtime artifacts are
  git-ignored.
- Provider keys are server-side only and never logged or returned.
- AI usage logs store content only when `AI_LOG_CONTENT=true`.
- No production secrets are in source control.

## Dependency audit results (2026-12-05)

| Ecosystem | Tool | Result |
|---|---|---|
| Python | `pip-audit -r requirements.txt` | **No known vulnerabilities** |
| Frontend | `npm audit` | **0 vulnerabilities** |
| Extension | `npm audit --audit-level=high` | **0 vulnerabilities** after Vite/esbuild upgrade |
| Secret scan | staged-diff regex + review | No credentials found |

The frontend is on `next@16.5.0` / React `19.3.1`; the previous Next 15.3.3
critical/high advisories are no longer present. Python migrated from
`python-jose` to `PyJWT 2.15.1`; the vulnerable `ecdsa` dependency is gone.

## Residual risks and limitations

1. **In-process login throttle** is per instance. A multi-worker deployment
   needs a shared store (Redis). Current deployment is one instance.
2. **sessionStorage token**: the token is not an HttpOnly cookie, so a successful
   XSS could read it. The app renders React text (no `dangerouslySetInnerHTML`)
   and does not evaluate user HTML; a strict CSP should be added at the frontend
   host.
3. **No email verification delivery**: registration marks accounts verified.
   This is an explicit product limitation, not a claim that email was verified.
4. **Hosted AI privacy**: if an operator configures Groq/OpenRouter/Gemini,
   prompts leave the device. The UI labels this and the default remains local.
5. **Extension host permissions** are broad (`<all_urls>`) because it supports
   many ATS domains. The manifest should be narrowed as vendor coverage is
   proven. It does not bypass CAPTCHA/auth.
6. **Free provider terms** change; a provider must be re-validated before
   enabling it. No paid provider is configured.
7. **Database backups** depend on the Neon plan. A restore drill must be done
   before production promotion.
8. **Integration credentials are write-only at the API but stored as plaintext
   columns** (`user_integrations.access_token` / `refresh_token`). They are no
   longer serialized to any response, but database-level encryption or a
   dedicated secret store is still required before production use of third-party
   integrations.

## Release gates

A release is blocked by any critical/high vulnerability without a documented
compensating control, any failed mandatory test, or any unverified core workflow.
Security checks are not silenced with `|| true`.

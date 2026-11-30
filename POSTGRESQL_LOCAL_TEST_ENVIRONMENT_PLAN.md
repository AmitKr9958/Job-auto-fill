# POSTGRESQL LOCAL TEST ENVIRONMENT — PROVISIONING PLAN

**Repository:** `C:\Users\amitk\jobpilot-pro`
**Prepared:** 2026-11-29
**Status:** PLAN ONLY — no software installed, no databases created, no services changed.

---

## 1. Environment inspection results

| Item | Finding |
|---|---|
| Windows | Windows 10 (64-bit) |
| Package manager: `winget` | Available (v1.30.310) |
| Package manager: Chocolatey | **Not installed** |
| Existing PostgreSQL installation | None found (`C:\Program Files\PostgreSQL` absent; no `pg_*` env vars; no `pg*` Windows service) |
| PostgreSQL Windows service | None present |
| PostgreSQL port (`5432`) | **Closed / available** (connection refused) |
| Common app ports (`5433`, `5434`, `8080`, `3000`, `5000`, `8000`, `8081`) | No LISTENING entries observed (port scan only) |
| Free disk space (C:) | **93 GB available** of 184 GB (50% used) |
| Test venv | `backend/.venv\Scripts\python.exe` (venv at `backend/.venv`) |
| PostgreSQL drivers in venv | `psycopg2` and `asyncpg` both importable |

Operational posture: a Windows host without Chocolatey; `winget` is the supported, native installation path. No existing PostgreSQL to coexist with and no port conflict on 5432.

---

## 2. Recommended installation method

**Use the official `winget` PostgreSQL installer.**

- `winget` is pre-installed on Windows 10/11 and delivers the official community installer from the Microsoft/v spectroscopic `PostgreSQL` channel.
- No Chocolatey step is needed, keeping the setup minimal and auditable.
- The installer is interactive but supports a silent/local path; it registers a `postgresql` Windows service and adds its `bin` directory to the system `PATH`.

**Version selected:** PostgreSQL **17 LTS** (17.12-2, `PostgreSQL.PostgreSQL.17`), the latest stable LTS available via `winget`.

---

## 3. Installation location

- **Default:** `C:\Program Files\PostgreSQL\16\`
- **Data directory:** `C:\Program Files\PostgreSQL\16\data\` (created by the installer)
- **Service:** `postgresql-x64-16` (or `postgresql` service name per installer)
- **Instance path separator:** the installer sets a `\Program Files` path; the plan uses forward slashes in all commands.

---

## 4. Dedicated test database and user (fully isolated)

| Item | Value | Isolation rationale |
|---|---|---|
| Test database | `jobpilot_test` | Not `jobpilot` (existing app DB), not `postgres` (default template), not any production/user DB. |
| Test role | `jobpilot_test` | Dedicated role, password set in configuration only (never echoed). |
| Schema ownership | `jobpilot_test` owns the test schema, tables, and indexes | Enables clean teardown and prevents cross-database leakage. |
| Application DB | `jobpilot` (existing, untouched) | Preserved. |
| Production / user DB | No changes | Nothing targeted. |

Connection string (password redacted): `postgresql://jobpilot_test:<redacted>@localhost:5432/jobpilot_test`

The venv's `postgresql+psycopg2` driver consumes this URL; the Alembic `env.py` strips `+psycopg2` → `postgresql://...` for migration mode.

---

## 5. Port availability

- **`5432` (default PostgreSQL port):** closed / available.
- This is the only network port this test environment needs.
- The existing application (`BACKEND_JWT_SECURITY_VERIFICATION`), the job-agent suite, and the browser extension are unrelated to this local PG test env; no conflict planned.
- If 5432 were occupied, the fallback is to use a non-default port (`5433`, `5434`, or `5435`) via `postgres.conf` and `listen_addresses`, and point `DATABASE_URL` at that port.

---

## 6. Database isolation strategy

1. **Dedicated instance:** one PostgreSQL instance serving only this test environment (separate from any production or user database).
2. **Dedicated database:** `jobpilot_test` is created and owned solely by role `jobpilot_test`.
3. **Dedicated role/permissions:** `jobpilot_test` holds only the privileges needed for the tests (connect, create, select, insert, update, delete on `jobpilot_test`).
4. **No destructive operations against existing databases:** the only drop/alter actions are scoped to `jobpilot_test` and its owned objects.
5. **Migration isolation:** Alembic runs against a clean, disposable database (`jobpilot_test`). The app's own `jobpilot` database is never touched.
6. **Service:** the `postgresql` service is left at its default (auto) start mode; no manual service changes are planned.

---

## 7. Exact commands planned (for approval before execution)

### 7.1 Install PostgreSQL (silent, default install location)

```bat
winget install --id PostgreSQL.PostgreSQL --exact --silent
```

Expected result: official installer runs silently; service `postgresql-x64-16` created; `bin` added to `PATH`.

### 7.2 Verify installation

```bat
pg_ctl --version
pg_lsclusters
net start | findstr /i "postgresql"
```

### 7.3 Create the test database and role (from an admin PowerShell/Command Prompt with `psql` on PATH)

```bat
set PGPASSFILE=<writable admin file>

psql -U postgres -c "CREATE ROLE jobpilot_test WITH LOGIN PASSWORD '<test-only-password>';"
psql -U postgres -c "CREATE DATABASE jobpilot_test OWNER jobpilot_test;"
```

(Change `postgres` to the superuser the installer sets; on Windows the default `postgres` superuser is used.)

### 7.4 Configure the application to use the test database (test-only env var, never committed)

```bat
set DATABASE_URL=postgresql+psycopg2://jobpilot_test:<test-only-password>@localhost:5432/jobpilot_test
```

In the project, this is set as a local environment variable only (e.g., a `backend/.env` file excluded from version control, or the shell environment).

### 7.5 Migration (only when PostgreSQL is available and approved)

```bat
cd backend
alembic upgrade heads
```

### 7.6 Integration tests (post-approval, after migration verification)

```bat
backend\.venv\Scripts\python.exe -m pytest backend/app/tests/ -q
```

---

## 8. Risks and rollback procedure

| Risk | Likelihood | Impact | Mitigation / Rollback |
|---|---|---|---|
| `winget` install interrupted or user prompts | Low–Medium | Partial install | Rerun `winget install`; if partial, uninstall via `winget uninstall PostgreSQL.PostgreSQL` and rerun. |
| Port 5432 occupied by another instance/service | Low | Blocked tests | Detect via `netstat -an` (LISTENING on 5432); if present and unwanted, stop/start that service; if the service is required, use a non-default port (`5433+`) and update `DATABASE_URL`. |
| Data directory permission issues (Program Files write-protected) | Low | Install fails | Install to a user-writable path (e.g., `C:\pg_test\data`) or run as the installer's configured user; do not place under `C:\Program Files` unless permissions allow. |
| Test database created, later found contaminated | Low | False results | Drop and recreate: `DROP DATABASE jobpilot_test; DROP ROLE jobpilot_test;` (superuser-only, scoped to the test env). |
| Migration partially applied to wrong database | Low | Corrupt dev DB | Never run `alembic upgrade heads` against `jobpilot`; the plan scopes the test DB to `jobpilot_test`. If a cross-DB run is suspected, recreate `jobpilot_test` and rerun. |
| Service name differs after upgrade | Low | Confused commands | Verify with `sc query` / `pg_lsclusters` before running PG commands. |
| Multiple PostgreSQL versions installed | Low | Port conflict | Uninstall older versions (`winget uninstall --id PostgreSQL.PostgreSQL`) or use a non-default port. |

**Rollback to a clean state:** if the environment is unusable, run these scoped commands (from `psql` as superuser) to tear down the test env only:

```bat
psql -U postgres -c "DROP DATABASE IF EXISTS jobpilot_test;"
psql -U postgres -c "DROP ROLE IF EXISTS jobpilot_test;"
```

This removes only the test database and role. No existing application database, no production data, and no other user databases are touched.

---

## 9. Acceptance checklist (for the approver)

- [ ] Confirm plan is approved as-is.
- [ ] Confirm disk space (93 GB free) is sufficient.
- [ ] Confirm `winget` is the preferred installer method.
- [ ] Confirm the test database name `jobpilot_test` and role `jobpilot_test` are acceptable.
- [ ] Confirm the test DB/role are scoped only to this plan (no existing data touched).
- [ ] After execution: verify `pg_ctl --version` reports PostgreSQL 16; `jobpilot_test` exists and is owned by `jobpilot_test`; port 5432 open for `localhost`; `alembic upgrade heads` succeeds on `jobpilot_test`; integration tests pass.

---

*Prepared for approval. No system changes have been made.*

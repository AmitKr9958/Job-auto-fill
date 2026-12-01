# DATABASE_MIGRATION_AND_RECOVERY.md

## JobPilot Pro — Database Migration & Recovery Procedure

> Operational guide for database migrations and recovery in the free-tier deployment.

---

## 1. Migration Architecture

### Migration Tool

- **Tool:** Alembic
- **Config:** `backend/app/db/migrations/alembic.ini`
- **Script Directory:** `backend/app/db/migrations/versions/`

### Migration Strategy

| Environment | Migration Behavior |
|-------------|-------------------|
| Development | Auto-create tables on startup |
| Staging | Auto-create tables on startup |
| Production | **Manual migrations only** (`CREATE_ALL_ON_START=false`) |

---

## 2. Migration Workflow

### 2.1 Create a Migration

```bash
# 1. Create migration from current models
cd backend
alembic revision --autogenerate -m "description of changes"

# 2. Review the generated migration
cat alembic/versions/<timestamp>_<description>.py

# 3. Apply the migration
alembic upgrade head
```

### 2.2 Review Checklist Before Applying

- [ ] Migration only adds new columns/tables (no destructive changes)
- [ ] Foreign keys are correct
- [ ] Indexes are added for frequently queried columns
- [ ] No default values break existing data
- [ ] Migration is idempotent (safe to re-run)

### 2.3 Apply to Production

```bash
# 1. Backup the database first
# (See Section 3)

# 2. Run migration
alembic upgrade head

# 3. Verify migration succeeded
alembic current

# 4. Verify tables exist
psql $DATABASE_URL -c "\dt"
```

---

## 3. Backup Procedures

### 3.1 Neon Point-in-Time Recovery (PITR)

Neon provides automated WAL archival and point-in-time recovery.

| Feature | Detail |
|---------|--------|
| **Backup frequency** | Continuous (WAL archival) |
| **Point-in-time recovery** | Up to 7 days |
| **Instant restore** | 6 hours via snapshots |
| **Manual snapshot** | One manual snapshot |

### 3.2 Backup Before Deployment

```bash
# 1. Create a snapshot via Neon dashboard (or via API)

# 2. Document the snapshot ID
# 3. Record the migration that will be applied
```

### 3.3 Database Connection Info

| Parameter | Detail |
|-----------|--------|
| Host | `ep-xxx.us-east-1.aws.neon.tech` |
| Port | `5432` |
| Database | `jobpilot` |
| SSL | Required (`sslmode=require`) |
| User | `jobpilot_test` |

---

## 4. Recovery Procedures

### 4.1 Rollback a Migration

```bash
# 1. Find the previous revision
alembic history

# 2. Rollback to the previous revision
alembic downgrade <previous_revision_id>

# 3. Verify rollback
alembic current
```

### 4.2 Restore from Snapshot

```bash
# 1. Create a new branch from a snapshot in Neon dashboard
# 2. Get the new connection string
# 3. Update DATABASE_URL in Render
# 4. Restart the backend
```

### 4.3 Restore Point-in-Time

```bash
# 1. In Neon dashboard, select "Restore" from the menu
# 2. Choose the desired timestamp
# 3. Create a new branch from that point
```

---

## 5. Migration Safety Checklist

### Before Deployment

- [ ] Backup created (snapshot ID recorded)
- [ ] Migration reviewed (no destructive changes)
- [ ] Rollback plan documented
- [ ] Migration tested on staging/sandbox first

### During Deployment

- [ ] Migration runs successfully
- [ ] No errors in log output
- [ ] `alembic current` shows the new revision

### After Deployment

- [ ] All tables present
- [ ] Indexes present
- [ ] Foreign keys valid
- [ ] No orphaned records
- [ ] Application works as expected

---

## 6. Common Migration Issues

| Issue | Cause | Resolution |
|-------|-------|------------|
| `relation "x" does not exist` | Migration not applied | Run `alembic upgrade head` |
| `duplicate table` | Migration already applied | Check `alembic current` |
| `foreign key constraint failed` | Referential integrity violation | Investigate and fix data |
| `column "x" already exists` | Migration applied twice | Rollback and re-apply |
| `permission denied` | Database user lacks rights | Grant CREATE privilege |

---

## 7. Migration Log

| Date | Migration | Result |
|------|-----------|--------|
| 2026-12-01 | Initial deployment | Applied |
| 2026-12-01 | Production hardening | Applied |

---

## 8. Recovery Runbook

### If the database becomes unreachable:

1. Check Render logs for deployment errors
2. Check Neon dashboard for compute status
3. Restart the backend service in Render
4. Verify `DATABASE_URL` is still correct
5. If the compute is paused, resume the compute in Neon

### If a migration fails:

1. Stop the backend (render restart)
2. Restore from the last snapshot
3. Re-apply the migration after fixing the issue

### If data is accidentally deleted:

1. Restore from the most recent snapshot
2. Verify data integrity
3. Notify the user

---

## 9. Connection String Format

```
DATABASE_URL=postgresql+psycopg2://user:password@host:port/database?sslmode=require
```

Example:
```
DATABASE_URL=postgresql+psycopg2://jobpilot_test:abc123@ep-xxx.us-east-1.aws.neon.tech/jobpilot?sslmode=require
```

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*

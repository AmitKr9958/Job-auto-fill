# ROLLBACK_AND_RECOVERY_GUIDE.md

## JobPilot Pro — Rollback & Recovery Guide

> Operational guide for rolling back deployments and recovering from failures.

---

## 1. Rollback Strategy

### 1.1 Deployment Artifacts

| Component | Source of Truth | Rollback Method |
|-----------|----------------|-----------------|
| Frontend | Vercel deployment history | Revert to previous deployment |
| Backend | Render deployment history | Rollback to previous deployment |
| Database | Neon snapshot or PITR | Restore from snapshot |
| GitHub Actions | Repository tags or SHAs | Revert workflow to previous commit |

### 1.2 Rollback Decision Framework

| Scenario | Rollback? | Action |
|----------|-----------|--------|
| Critical bug in production | ✅ Yes | Rollback to last known good |
| Minor UI bug | ❌ No | Hotfix in next deployment |
| New feature breaking existing feature | ✅ Yes | Rollback |
| Database migration breaking | ✅ Yes | DATABSE rollback |
| Deployment configuration error | ✅ Yes | Revert config |

---

## 2. Vercel Rollback

### 2.1 Via Dashboard

1. Go to Vercel dashboard → project → Deployments
2. Find the previous deployment (working)
3. Click the three dots → **Rollback**
4. Confirm

### 2.2 Via CLI

```bash
# List all deployments
vercel ls

# Rollback to a specific deployment
vercel rollback <deployment-id>
```

### 2.3 Rollback Checklist

- [ ] Confirm the previous deployment was working
- [ ] Verify the deployment ID
- [ ] Execute rollback
- [ ] Verify the frontend loads correctly

---

## 3. Render Rollback

### 3.1 Via Dashboard

1. Go to Render dashboard → web service
2. Click **Deployments** tab
3. Find the previous deployment
4. Click the three dots → **Rollback**

### 3.2 Via CLI

Render does not have an official CLI rollback command, so use the dashboard.

### 3.3 Rollback Checklist

- [ ] Confirm the previous deployment was working
- [ ] Check Render dashboard for deployment history
- [ ] Execute rollback
- [ ] Verify the backend health endpoint

---

## 4. Neon Database Rollback

### 4.1 Point-in-Time Recovery (PITR)

**Best for:** Recovering to a specific point before an incident.

1. Go to Neon dashboard → project → Database
2. Click **Restore** (or **Branch** → **Restore**)
3. Enter the desired timestamp
4. Neon creates a new branch from that point
5. Update the `DATABASE_URL` in Render to point to the new branch
6. Restart the backend

### 4.2 Snapshot Restoration

**Best for:** Restoring to a known good snapshot.

1. In Neon dashboard, find the last known good snapshot
2. Click **Restore**
3. Neon creates a new branch
4. Update `DATABASE_URL` and restart

### 4.3 Recovery Checklist

- [ ] Identify the point-in-time
- [ ] Create a new restore branch
- [ ] Update `DATABASE_URL` in Render
- [ ] Restart the backend
- [ ] Verify database connectivity
- [ ] Verify data integrity

---

## 5. GitHub Actions Rollback

### 5.1 Via Repository

1. Go to repository → Actions → workflow
2. Find the previous successful run
3. Click **Roll back** (or restore previous commit)

### 5.2 Via Commit

```bash
# Revert to a previous commit
git revert <commit-hash>
git push origin feature/production-hardening
```

---

## 6. Recovery Procedure

### 6.1 Database Unreachable

| Step | Action |
|------|--------|
| 1 | Check Render logs for database connection errors |
| 2 | Check Neon dashboard for compute status |
| 3 | Restart backend in Render |
| 4 | If still down, resume Neon compute in dashboard |
| 5 | Verify `DATABASE_URL` is correct |
| 6 | Verify migration is current |

### 6.2 Backend Crash Loop

| Step | Action |
|------|--------|
| 1 | Check Render logs |
| 2 | Verify environment variables are set |
| 3 | Verify `DATABASE_URL` is reachable |
| 4 | Check for dependency errors |
| 5 | Restart backend |
| 6 | If persistent, revert to previous Render deployment |

### 6.3 Frontend Build Error

| Step | Action |
|------|--------|
| 1 | Check Vercel build logs |
| 2 | Verify environment variables are set |
| 3 | Check for TypeScript errors |
| 4 | Update dependencies if needed |
| 5 | Re-merge the fix |
| 6 | Trigger new deployment |

### 6.4 Scheduler Not Running

| Step | Action |
|------|--------|
| 1 | Check GitHub Actions workflow runs |
| 2 | Check backend logs for scheduled task execution |
| 3 | Verify `RENDER_WEBHOOK_URL` secret is set |
| 4 | Trigger a test task manually |
| 5 | Verify pending jobs are executed |

---

## 7. Pre-Deployment Checklist

| Check | Done |
|-------|------|
| Backed up database | ✅ |
| Reviewed migration | ✅ |
| Verified rollback plan | ✅ |
| Tested in staging | ✅ |
| Confirmed no secrets in code | ✅ |
| Verified all environment variables | ✅ |

---

## 8. Recovery Contacts

- **Vercel support:** Via dashboard
- **Render support:** Via dashboard
- **Neon support:** Via dashboard
- **GitHub support:** Via support portal

---

## 9. Recovery Runbook

| Symptom | First Action | Second Action | Third Action |
|---------|-------------|---------------|--------------|
| No frontend | Check Vercel deployments | Revert to previous | Check environment variables |
| No backend | Check Render logs | Revert to previous | Check env vars |
| Database down | Check Neon compute | Resume compute | Check URL and restart |
| Scheduled jobs not running | Check GitHub Actions | Trigger test job | Check backend logs |
| User data lost | Restore from snapshot | Verify data | Notify users |

---

## 10. Disaster Recovery Plan

### 10.1 Scenario: Total Platform Failure

1. **Identify** the failed component (frontend, backend, or database)
2. **Isolate** the issue
3. **Revert** the failing component to the last known good state
4. **Verify** connectivity
5. **Notify** users if a significant outage occurred
6. **Document** the incident

### 10.2 Scenario: Data Corruption

1. **Restore** from the most recent snapshot
2. **Verify** data integrity (count, checksum)
3. **Notify** affected users
4. **Document** the cause and fix

### 10.3 Scenario: Security Breach

1. **Immediately rotate** all secrets (SECRET_KEY, database credentials)
2. **Revoke** all user sessions (force re-login)
3. **Audit** recent changes
4. **Notify** affected users
5. **Restore** from clean backup if needed

---

## 11. Cost Recovery

If a paid upgrade becomes necessary:

| Service | When | Cost at That Point |
|---------|------|--------------------|
| Vercel | 1M requests/month | Vercel Pro: $20/mo |
| Render | 750 instance hours/month | Render Experience: ~$10/mo |
| Neon | 1 GB storage / 100 CU-hours | Neon Standard: ~$25/mo |

**Recommendation:** Monitor usage and upgrade *before* hitting critical limits.

---

## 12. Post-Incident Review

After any significant incident:

1. **Document** the timeline
2. **Root cause analysis** — What caused the failure?
3. **Lessons learned** — How can we prevent it?
4. **Action items** — What will we fix?

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*

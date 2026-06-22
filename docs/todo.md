# Future Features

Features identified during the production-readiness audit that are deferred to future iterations. These are not part of the current release scope but represent valuable enhancements for the backup monitoring platform.

---

## 1. Cursor-Based Pagination for Backup Jobs

**Context:** `listBackupJobsForApp()` returns all jobs at once. Two TODO comments exist in `backup-jobs-service.ts` (lines 106, 137). As Apps accumulate backup history, this will cause performance degradation on both backend (memory) and frontend (DOM rendering).

**Scope:**
- Add `limit` + `cursor` query params to `GET /api/backup-jobs`
- Implement cursor-based pagination in `listBackupJobsForApp()`
- Consolidate the two near-duplicate list functions (`listJobsByApp` and `listBackupJobsForApp`)
- Update the frontend backup history table to support pagination (reuse `DataTablePagination`)
- Show "Load more" or page navigation on the App detail page

**Effort:** Medium

---

## 2. User Management CRUD

**Context:** The Users page (`_auth/users/index.tsx`) is read-only — just a table of users with no create, edit, delete, or password reset actions. In `full` mode, users can only be created via the CLI script `npm run user:create`.

**Scope:**
- Backend: add routes for user creation (via API, not just CLI), editing (name, email), disabling/deleting, and password reset
- Frontend: build user management forms and dialogs
- In `password` mode: only the Owner exists, management is limited to password reset
- In `full` mode: full CRUD for multiple users
- Should be implemented alongside or after role-based access control (only admins can manage users)

**Effort:** Medium-Large

---

## 3. Notification System for Backup Events

**Context:** When a Backup Job fails or is rejected, the only indication is a status badge on the App detail page. There are no proactive alerts — the operator must manually check the dashboard.

**Scope:**
- Define notification events: job failed, job rejected, job stale (triggered but no result after N hours)
- Support at least one notification channel: email, webhook (outbound POST), or in-app notifications
- Backend: event emitter pattern in the backup job state machine, notification dispatch service
- Frontend: notification preferences page (which events, which channels), notification bell/inbox in the sidebar
- Optional: notification history (persist and display past notifications)

**Effort:** Large

---

## 4. Scheduled/Recurring Backup Triggers

**Context:** Backup jobs can only be triggered manually by the operator or self-reported by Apps. There is no way to schedule automatic recurring backups (e.g., "every day at 2 AM" or "every Sunday").

**Scope:**
- Backend: cron-like scheduler that auto-triggers backups based on App-level schedule config
- Schedule stored per App (e.g., cron expression or simple interval + time-of-day)
- Frontend: schedule configuration UI on the App detail page (cron picker or simple form)
- Display next scheduled run time
- Respect concurrency guard (skip if a job is already active)
- Notification when a scheduled trigger fails

**Effort:** Large

---

## 5. Role-Based Access Control (RBAC)

**Context:** All authenticated users have equal privileges — there is no distinction between an admin who can manage Apps/Storage Targets/Users and a viewer who should only read dashboards.

**Scope:**
- Define roles: at minimum `admin` (full access) and `viewer` (read-only)
- Store role on the user record (extend Better Auth user schema)
- Backend: role-checking middleware that replaces or wraps `requireAuth` per route (e.g., `requireRole('admin')` for mutations)
- Frontend: conditionally render actions (create, edit, delete, trigger) based on user role
- Users page: admin can assign/change roles
- Should be implemented before or alongside User Management CRUD

**Effort:** Large

---

## 6. CI/CD Pipeline

**Context:** No automated CI/CD exists. Testing, linting, typechecking, and building are all manual via `make` commands. There is no enforcement that code passes checks before merging.

**Scope:**
- GitHub Actions workflow (or similar) triggered on push and pull request
- Steps: `make install` → `make typecheck` → `make lint` → `make test` → `make build`
- Cache `node_modules` for faster runs
- Branch protection rule: require CI pass before merge
- Optional: Docker build + push on tagged releases
- Optional: deploy step for self-hosted instances

**Effort:** Medium

---

## 7. Backup File Browse and Restore

**Context:** The app can trigger backups and track their status, but operators cannot browse backup artifacts, verify integrity, or initiate a restore. This is a significant gap for a backup monitoring platform.

**Scope:**
- Backend: API to list backup artifacts for a given job (requires App cooperation — Apps would report artifact metadata)
- Backend: API to initiate a restore (similar to trigger — sends a restore command to the App)
- Frontend: artifact browser on the App detail page (list of backup files with sizes, dates)
- Frontend: restore button with confirmation dialog
- Optional: integrity verification (checksum comparison)

**Effort:** Very Large

---

*Last updated: Production readiness audit*

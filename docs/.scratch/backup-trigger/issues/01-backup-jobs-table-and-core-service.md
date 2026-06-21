Status: ready-for-agent

## What to build

The foundational data layer for the backup trigger workflow. Add the `backup_jobs` table to the database and build the core service module that all subsequent slices depend on.

**Database migration** in `db-init-service`: create the `backup_jobs` table with all columns defined in the PRD (id, app_id FK, storage_target_id FK, triggered_by, status, triggered_at, started_at, completed_at, bytes_uploaded, duration_seconds, error_message, callback_url, created_at, updated_at). IDs are TEXT prefixed with `bk_`. Foreign keys reference `apps` and `storage_targets`. Backup jobs are NOT cascade-deleted when an App is soft-deleted.

**backup-jobs-service** with these core functions:
- `createJob(input)` — inserts a new record, returns the created job
- `getJobById(id)` — fetches a single job by ID
- `listJobsByApp(appId)` — returns all jobs for an App, sorted by `triggered_at` desc, joining Storage Target name
- `hasActiveJob(appId)` — returns boolean: true if any job for the App has status `triggered` or `in_progress`
- `updateStatus(id, newStatus, metadata)` — updates status and optional fields (started_at, completed_at, bytes_uploaded, duration_seconds, error_message). Enforces valid transitions only.

**Status transition rules**:
- `triggered` → `in_progress`
- `in_progress` → `success`, `failed`
- `triggered` → `rejected`
- No other transitions are valid. Throw on invalid transitions.

**Backend Zod schemas** (snake_case per ADR-0006) for the backup job entity and internal types.

**Service-level tests** covering: create, list, hasActiveJob (true/false), updateStatus with valid transitions, updateStatus rejecting invalid transitions, list sorted order, jobs preserved after App soft-delete.

## Acceptance criteria

- [ ] `backup_jobs` table is created by `initDatabase()` with all columns and foreign keys
- [ ] `createJob` inserts a record with a `bk_` prefixed ID and returns the full job object
- [ ] `listJobsByApp` returns jobs sorted by `triggered_at` desc with Storage Target name included
- [ ] `hasActiveJob` returns true when a job is `triggered` or `in_progress`, false otherwise
- [ ] `updateStatus` enforces valid transitions and throws on invalid ones
- [ ] Backup job records survive App soft-delete (not removed or modified)
- [ ] All service functions have unit tests following the pattern in `storage-targets-service.test.ts`
- [ ] Backend Zod schema exists for the backup job response type (snake_case)

## Blocked by

None - can start immediately

Status: ready-for-agent

## What to build

The operator-facing endpoint to list backup job history for an App. This is the read side of the backup history that the frontend DataTable will consume.

### Endpoint: `GET /api/backup-jobs`

Authenticated via session (`requireAuth`). Query parameters:
- `app_id` (required, integer) — the App whose history to list

**Response**: an array of backup job records for the App, sorted by `triggered_at` descending (most recent first). Each record includes:
- All `backup_jobs` fields (id, app_id, storage_target_id, triggered_by, status, triggered_at, started_at, completed_at, bytes_uploaded, duration_seconds, error_message, created_at, updated_at)
- `storage_target_name` — the name of the Storage Target (joined from `storage_targets` table). If the Storage Target has been soft-deleted, still include its name (the record is preserved).

**Soft-delete interaction**:
- Only include jobs for Apps that are NOT soft-deleted (the endpoint is for viewing active App history)
- Jobs belonging to soft-deleted Apps are excluded from this listing (they can be surfaced later if needed, but are out of scope for now)

### Backend service

A `listBackupJobsForApp(appId)` function in `backup-jobs-service` (may extend the core `listJobsByApp` from slice 01, or this may be the same function — implementer's choice). The function JOINs with `storage_targets` to get the target name.

### Backend schema (ADR-0006)

Zod response schema (snake_case) for the backup job list item, including `storage_target_name`.

### Route-level tests (Supertest + buildApp)

- Auth guard: returns 401 without session
- Returns empty array when App has no backup jobs
- Returns jobs sorted by `triggered_at` desc
- Each job includes `storage_target_name`
- Excludes jobs for soft-deleted Apps
- Returns 400 when `app_id` is missing
- Handles jobs where Storage Target has been soft-deleted (still returns target name)

## Acceptance criteria

- [ ] `GET /api/backup-jobs?app_id=:id` requires session authentication
- [ ] Returns backup jobs sorted by `triggered_at` descending
- [ ] Each job includes `storage_target_name` from the joined Storage Target
- [ ] Jobs for soft-deleted Apps are excluded from the listing
- [ ] Jobs referencing soft-deleted Storage Targets still include the target name
- [ ] Returns empty array when no jobs exist for the App
- [ ] Returns 400 when `app_id` query parameter is missing
- [ ] Route-level tests cover all above behaviors

## Blocked by

- `04-app-facing-backup-api`

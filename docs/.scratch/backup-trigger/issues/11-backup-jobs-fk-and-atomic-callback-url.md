Status: ready-for-agent

## What to build

Two data-layer issues found during code review:

### 1. backup_jobs foreign keys use ON DELETE CASCADE

The `backup_jobs` table defines:
```sql
FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
FOREIGN KEY (storage_target_id) REFERENCES storage_targets(id) ON DELETE CASCADE
```

The PRD explicitly states: "Backup job records are **not** cascade-deleted when an App is soft-deleted — they are preserved as historical records." While `ON DELETE CASCADE` only fires on hard-delete (not soft-delete via `deleted_at`), the intent is to preserve backup history. If a future feature introduces hard-delete cleanup, all backup history would be silently lost.

**Fix**: change both FKs from `ON DELETE CASCADE` to `ON DELETE SET NULL`. This preserves the backup job record while nulling the FK reference when the parent is hard-deleted. Since SQLite doesn't support `ALTER TABLE ... DROP CONSTRAINT`, the fix requires a table rebuild migration in `db-init-service`:
- Create `backup_jobs_new` with corrected FKs
- Copy data from `backup_jobs`
- Drop `backup_jobs`, rename `backup_jobs_new` to `backup_jobs`
- Recreate the `idx_backup_jobs_app_triggered` index
- Make the migration idempotent (check if already migrated)

Also update `backupJobSchema` and `createBackupJobSchema` to allow nullable `app_id` and `storage_target_id` (since they can become null after parent deletion). Update `getJobById`, `listJobsByApp`, and `listBackupJobsForApp` queries to handle null FK values gracefully.

### 2. Non-atomic callback_url assignment in triggerBackupJob

In `triggerBackupJob`, the backup job is created via `createJob()` without a `callback_url`, then immediately updated with a separate `UPDATE` statement to set the callback URL. This creates a tiny window where the job exists without a `callback_url`. If the process crashes between these two statements, an orphaned job record remains.

**Fix**: generate the job ID before creating the job, construct the callback URL using that ID, and pass both to `createJob()` in a single insert. Alternatively, pass the `callback_url` as part of the `createJob` input. Either approach eliminates the two-step write.

Add/update tests:
- Migration: existing backup_jobs data survives the table rebuild
- Migration: new FKs use SET NULL behavior (hard-delete App → backup job's app_id becomes null)
- `triggerBackupJob`: job is created with `callback_url` already set (no separate UPDATE)
- Existing backup-jobs-service tests still pass

## Acceptance criteria

- [ ] `backup_jobs` FKs use `ON DELETE SET NULL` instead of `ON DELETE CASCADE`
- [ ] Migration in `db-init-service` is idempotent and preserves existing data
- [ ] `triggerBackupJob` creates the job with `callback_url` in a single insert (no separate UPDATE)
- [ ] Zod schemas allow nullable `app_id` and `storage_target_id` on the response type
- [ ] Migration tests verify data preservation and SET NULL behavior
- [ ] Existing service and route tests still pass

## Blocked by

None - can start immediately

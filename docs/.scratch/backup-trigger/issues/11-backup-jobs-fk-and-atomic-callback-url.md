Status: partially-implemented

## What was built

### 1. backup_jobs foreign keys use ON DELETE CASCADE → **SHELVED**

The `backup_jobs` table defines:
```sql
FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
FOREIGN KEY (storage_target_id) REFERENCES storage_targets(id) ON DELETE CASCADE
```

**Shelved reason**: Both `apps` and `storage_targets` are soft-deleted only in production code (no hard-delete endpoint or code path exists). The CASCADE constraint is completely dormant — it never fires. The fix would require a SQLite table rebuild migration (no `ALTER TABLE ... DROP CONSTRAINT` in SQLite) plus making FK columns nullable in Zod schemas and query functions. This is a YAGNI (You Aren't Gonna Need It) case. Revisit only if hard-delete is ever planned — FK review belongs in that feature's scope, not preemptively.

### 2. Non-atomic callback_url assignment in triggerBackupJob → **IMPLEMENTED**

In `triggerBackupJob`, the backup job is created via `createJob()` without a `callback_url`, then immediately updated with a separate `UPDATE` statement to set the callback URL. This creates a tiny window where the job exists without a `callback_url`. If the process crashes between these two statements, an orphaned job record remains.

**Fix**: generate the job ID before creating the job, construct the callback URL using that ID, and pass both to `createJob()` in a single insert. Alternatively, pass the `callback_url` as part of the `createJob` input. Either approach eliminates the two-step write.

## Acceptance criteria

- [x] `triggerBackupJob` creates the job with `callback_url` in a single insert (no separate UPDATE)
- [x] Existing service and route tests still pass (384/384)
- [ ] `backup_jobs` FKs use `ON DELETE SET NULL` instead of `ON DELETE CASCADE` — **shelved** (see above)
- [ ] Migration tests, nullable FK schemas, SET NULL behavior — **shelved** (same reason)

## Blocked by

None

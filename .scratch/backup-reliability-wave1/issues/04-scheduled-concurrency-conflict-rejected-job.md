# 04: Record rejected Backup Job on scheduled concurrency conflict (ADR-0011)

**What to build:** Bring scheduled Backup Triggers into compliance with ADR-0011 by recording a `rejected` Backup Job with `failure_reason: 'concurrency_conflict'` whenever a scheduled Trigger encounters an already-active Backup Job for that Project, while preserving `409 Conflict` (no `rejected` row) for manual Triggers. Surface the new failure reason with a `"Concurrency conflict"` label in the frontend Backup Job UI and add a brief clarification note to ADR-0011.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `'concurrency_conflict'` is added to the backend `BACKUP_FAILURE_REASONS` schema and the frontend `BackupFailureReason` type and label map (`"Concurrency conflict"`).
- [ ] When a scheduled Trigger (`mode: 'scheduled'`) runs for a Project that already has an active Backup Job (`triggered` or `in_progress`), the manager inserts and returns a `rejected` Backup Job with `triggered_by: 'scheduled'`, `failure_reason: 'concurrency_conflict'`, `completed_at` set, and `error_message` referencing the active Backup Job ID (without dispatching an outbound trigger request).
- [ ] Manual Triggers (`mode: 'manual'`) continue throwing `409 Conflict` with the active `job_id` detail and do not insert a `rejected` Backup Job row.
- [ ] ADR-0011 includes a concise clarification note documenting that `rejected` conflict records apply to scheduled Triggers while manual Triggers return `409 Conflict`.
- [ ] Backend tests (HTTP manual trigger and scheduler scheduled trigger against real SQLite) and frontend component tests verify both paths and the `"Concurrency conflict"` UI label.

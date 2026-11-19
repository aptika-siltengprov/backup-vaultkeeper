# 01: Sweep expired Backup Jobs on start/upload, enforce local upload realpath, and make /result idempotent

**What to build:** Ensure expired Backup Jobs cannot be revived between scheduler sweeps when transitioning to `in_progress` or streaming a local upload, block symlink escapes on local backup uploads via `realpath` containment, and make `POST /api/backup-jobs/:id/result` return `200 OK` on identical retries of terminal Backup Jobs while keeping conflicting retries at `409 Conflict`. Document `/result` idempotency in the client integration guide.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Transitioning a `triggered` Backup Job to `in_progress` sweeps expired jobs for the Project first and rejects jobs that have already timed out or expired.
- [ ] Streaming a local upload (`PUT /api/backup-jobs/:id/upload`) sweeps expired jobs for the Project before checking job status and rejects expired jobs with `409 Conflict`.
- [ ] Streaming a local upload verifies via `realpath` that the resolved destination directory stays strictly inside the resolved Storage Target base directory before writing, returning `403 Forbidden` if a symlink escapes the base directory.
- [ ] Reporting a result (`POST /api/backup-jobs/:id/result`) for a Backup Job already in a terminal state (`success`, `failed`, or `rejected`) returns `200 OK` with the existing Backup Job record when `status`, `file_name`, `bytes_uploaded`, `sha256`, and `error_message` match the persisted job.
- [ ] Reporting a conflicting result payload for an already-terminal Backup Job still returns `409 Conflict` without modifying the persisted record.
- [ ] Client integration documentation explains the idempotent retry semantics of `POST /api/backup-jobs/:id/result`.
- [ ] End-to-end HTTP route tests cover expired-job sweeping on start/upload, symlink escape rejection on local upload, identical-retry `200 OK`, and conflicting-retry `409 Conflict`.

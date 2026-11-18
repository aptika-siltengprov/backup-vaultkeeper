# 04: Add explicit self-reported `/start` lifecycle and retire `/report`

**What to build:** Self-reported backups begin in a visible `in_progress` state via an explicit start endpoint backed by transactional and database-level single-active-job enforcement, while legacy post-hoc reporting via `/report` is retired cleanly.

**Blocked by:** 03: Expire stalled Backup Jobs via lease, sweeper, and heartbeat renewal

**Status:** ready-for-agent

- [ ] `POST /api/backup-jobs/start` (authenticated via **Backup Key**) accepts an optional `storage_target_id` (falling back to the **Project**'s **Default Storage Target**), creates an `in_progress` **Backup Job** (`triggered_by = 'self'`) with an initial lease, and returns `{ job_id, storage_target_id, path_prefix }` where `path_prefix` is `<project_id>/<job_id>/`.
- [ ] `/start` returns `409 Conflict` if the **Project** already has an active **Backup Job**, and `4xx` for an archived **Project**, inactive/missing **Storage Target**, disabled `sftp` target, or unconfigured default target.
- [ ] An append-only migration adds a partial unique index enforcing at most one active (`triggered` or `in_progress`) **Backup Job** per **Project**, paired with transactional active-job checking on creation.
- [ ] `POST /api/backup-jobs/report` returns `410 Gone` directing callers to `POST /api/backup-jobs/start` and `POST /api/backup-jobs/:id/result`; post-hoc `selfReport` job creation is removed.
- [ ] HTTP API and migration tests cover happy-path `/start`, default target fallback, concurrent `409` conflicts, rejection cases, `410` on `/report`, and crash recovery via ticket 03's lease expiry.

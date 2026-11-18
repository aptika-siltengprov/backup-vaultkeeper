# 03: Expire stalled Backup Jobs via lease, sweeper, and heartbeat renewal

**What to build:** A crashed or stalled backup client no longer permanently locks a **Project** in `in_progress`, while legitimate long-running backups can renew their lease within a bounded maximum runtime and late completion claims after expiry are rejected.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Typed environment configuration defines `BACKUP_JOB_LEASE_MINUTES` (default `30`) and `BACKUP_JOB_MAX_RUNTIME_HOURS` (default `24`), documented in example environment settings; the `triggered` timeout remains 30 seconds.
- [ ] An append-only migration adds lease expiration tracking to **Backup Job**s.
- [ ] `POST /api/backup-jobs/:id/heartbeat` (authenticated via **Backup Key** for the owning **Project**) extends the lease of an active `in_progress` **Backup Job**, never exceeding `started_at` plus the maximum runtime cap.
- [ ] Both the 60-second scheduler tick and active-job checks sweep expired `triggered` and `in_progress` **Backup Job**s to `failed` with a clear timeout message.
- [ ] Calling `POST /api/backup-jobs/:id/result` on an expired or `failed` **Backup Job** returns `409 Conflict` and keeps `failed` terminal.
- [ ] HTTP API and scheduler tick tests cover tick expiry, lazy active-job expiry, heartbeat lease extension, max-runtime cap enforcement, `409` on late completion, and unblocking subsequent backups after a crash.

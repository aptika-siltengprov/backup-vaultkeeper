# 06: Harden Scan Lifecycle, Pruning, Graceful Shutdown, and Scheduled Retry Backoff

**What to build:** Eliminate scan lifecycle race conditions, data divergence after consecutive failures, orphaned processes/directories on restart, and week-long blind spots after transient scheduled failures.

**Blocked by:** 01: Harden SSRF Guard, Git Subprocess, File Containment, and Input Validation, 05: Prevent OOM Crashes and Move Manual Scans to Async 202 With Polling

**Status:** ready-for-agent

- [ ] 30-scan history pruning always retains each **Dependency Target**'s most recent `status = 'success'` scan so 30 consecutive failures never zero out **Project Hub** or global overview counts.
- [ ] An append-only migration adds a partial unique index on `dependency_scans(target_id) WHERE status = 'running'`, and scan completion updates guard on `WHERE id = ? AND status = 'running'` so late completions after a stale timeout cannot overwrite a newer scan.
- [ ] Deleting a **Dependency Target** mid-scan aborts persistence cleanly without unhandled foreign-key errors or empty HTTP 200 responses.
- [ ] Editing a **Dependency Target**'s ecosystem or source configuration (`ecosystem`, `source_type`, `repo_url`, `branch`, `local_path`, `subpath`) returns `409 Conflict` if a scan is `running`, and otherwise clears existing snapshot packages/vulnerabilities and resets `last_scan_at`/`last_scan_status` to `null`.
- [ ] Scheduled **Dependency Scans** re-check that the parent **Project** is not archived right before executing, and failed scheduled scans (`daily` and `weekly`) retry after a 6-hour backoff while preserving the normal 24h/7d cadence after a `success` scan.
- [ ] Server and scheduler shutdown handlers (`SIGTERM`/`SIGINT`) abort in-flight scans via `AbortSignal` so `git` terminates and temporary directories clean up, and startup/periodic reconciliation marks orphaned stale `running` scans `failed` and removes stale `/tmp/meeatwork-dep-git-*` directories.
- [ ] Backend tests verify 30-failure pruning retention, delete/edit/stale-timeout/archive races, `AbortSignal` shutdown cancellation, orphan reconciliation, and 6-hour failed-schedule retry backoff.

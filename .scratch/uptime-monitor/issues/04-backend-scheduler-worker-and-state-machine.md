# 04: Backend — Scheduler Queue Loop, Worker Process, State Machine & Auto-Incidents

**What to build:** Implement the 10-second uptime scheduler tick, SQLite-backed durable job queue with lease locking, standalone `uptime-worker` process, **Monitor State** transitions (`UP`, `DEGRADED`, `DOWN`, `UNKNOWN`), and automatic **Incident** creation and recovery resolution.

**Blocked by:** 02: Backend — Monitors CRUD, Secret Masking, Tags & Bulk Actions API, 03: Backend — Probe Executors (http, tcp, dns, ssl), Assertions & SSRF Guard

**Status:** ready-for-agent

- [ ] The uptime scheduler runs a 10-second tick loop that enqueues due non-`PAUSED` **Monitor**s into `uptime_check_queue` without creating duplicate/overlapping jobs (`UNIQUE(monitor_id)`), reclaims expired `running` leases older than 60 seconds back to `pending`, and updates `uptime_system_heartbeats` for `scheduler`.
- [ ] Active **Monitor**s that have not recorded a check result within $3\times$ their `interval_seconds` are automatically transitioned to **Monitor State** `UNKNOWN` during scheduler ticks.
- [ ] A standalone worker entry point (`uptime-worker`) claims `pending` queue items in a synchronous SQLite transaction, executes the **Check Cycle** asynchronously outside the transaction, and writes results + state updates in a synchronous transaction while updating `uptime_system_heartbeats` for `worker`.
- [ ] Consecutive failed **Check Cycle**s increment `consecutive_failures`; once `consecutive_failures >= failure_threshold` (default `2`), the **Monitor** transitions to `DOWN` and automatically opens a `down` **Incident** (if none is currently open) with `detected` and `opened` timeline events.
- [ ] Passing **Check Cycle**s whose latency exceeds `degraded_threshold_ms` (or `ssl` checks with `ssl_days_remaining <= ssl_warn_days`) transition the **Monitor** to `DEGRADED`, optionally opening a `degraded` **Incident** when `incident_on_degraded` is enabled.
- [ ] A single normal passing **Check Cycle** resets `consecutive_failures = 0`, transitions the **Monitor** to `UP`, and automatically resolves any open automatic **Incident** (recording `resolved_at`, `duration_seconds`, and `recovered` / `resolved` timeline events).
- [ ] `Makefile` (`make dev`), `apps/backend/package.json` (`dev:worker`), and `compose.yaml` / `compose.prod.yaml` are configured to run the standalone worker process alongside existing services.

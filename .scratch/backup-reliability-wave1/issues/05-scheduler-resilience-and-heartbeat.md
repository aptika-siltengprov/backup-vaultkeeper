# 05: Scheduler tick overlap lock, bounded concurrency, catch-up, and health heartbeat

**What to build:** Prevent backup scheduler ticks from overlapping or stalling on slow Projects, recover short missed-minute gaps in memory without replaying hours of downtime across restarts, and expose a persisted scheduler heartbeat on `GET /api/health` so operators can detect silent scheduler outages without breaking Docker's backend healthcheck.

**Blocked by:** 04: Record rejected Backup Job on scheduled concurrency conflict (ADR-0011)

**Status:** ready-for-agent

- [ ] The scheduler tick loop enforces an in-flight overlap lock so a new tick firing while a previous tick is still running is skipped with a warning log rather than executing concurrently.
- [ ] Scheduled Backup Triggers and scheduled Backup File Verifications execute with bounded concurrency (limit 5, via `Promise.allSettled`) so slow Projects do not block unrelated Projects.
- [ ] The scheduler tracks `lastProcessedMinute` in memory (never persisted across restarts) and evaluates missed minutes sequentially up to a cap of 5 minutes per tick.
- [ ] Append-only database migration adds a generic `process_heartbeats` table (`process_name`, `last_tick_at`, `last_tick_duration_ms`, `status`, `updated_at`), and the scheduler upserts the `'scheduler'` heartbeat row at the end of every tick.
- [ ] `GET /api/health` includes a non-fatal `scheduler: { status: 'ok' | 'stale' | 'unknown', lastTickAt, lastTickDurationMs }` object (marking `stale` when `last_tick_at` is older than 3 minutes, `unknown` when absent) while always returning HTTP `200`.
- [ ] ADR-0011 includes a brief note documenting the in-flight overlap guard and bounded in-memory catch-up window.
- [ ] Scheduler tick tests (against real SQLite) verify the overlap lock, bounded concurrency, 5-minute in-memory catch-up cap, and heartbeat persistence; health route tests verify `ok`, `stale`, and `unknown` scheduler states with HTTP `200`.

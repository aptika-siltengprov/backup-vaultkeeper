# Scheduler Architecture and Concurrency

To implement Scheduled/Recurring Backup Triggers and Scheduled Backup File Verification, the monitoring system needs a scheduler mechanism. This document outlines the architectural decisions and trade-offs made for the scheduler process, schedule monitoring, verification strategy, and concurrency.

## Considered Options

- **In-process scheduler** vs **Separate process**:
  - *In-process (rejected)*: Running the scheduler inside the main Express process. Simple to deploy, but risks orphaned processes, blocking the event loop on heavy tasks, and tighter coupling.
  - *Separate process (chosen)*: Running the scheduler as a standalone Node.js process using a separate CLI entry point. Provides clean process boundaries, better memory isolation, and avoids crashing the web server if a scheduled task has an uncaught exception.

- **Stateless tick-polling** vs **Dynamic in-memory timers**:
  - *Dynamic timers (rejected)*: Setting up `node-cron` timers in memory and tracking database updates to dynamically cancel/reschedule them. Complex and prone to synchronization bugs.
  - *Stateless tick-polling (chosen)*: Running a simple, stateless loop that ticks every 60 seconds, queries active schedules from the database, evaluates if their cron expressions match the current minute using `node-cron`, and fires execution. Simple, bug-free, and handles database updates automatically on the next tick.
  - *In-flight overlap guard & bounded catch-up*: Each backup-trigger tick acquires an in-memory overlap lock (`isTickInFlight`), skipping concurrent ticks with a warning log, and tracks `lastProcessedMinute` in memory (never persisted across restarts) to sequentially catch up missed minutes up to a cap of 5 minutes per tick. Scheduled verification runs under a separate in-memory overlap lock (`isVerificationInFlight`, skipping overlapping minutes with no catch-up replay) so long-running streaming SHA-256 verification cannot head-of-line block lease sweeps or scheduled backup triggers. Project tasks execute with bounded concurrency (limit 5 via `Promise.allSettled`).

- **Trigger concurrency conflict**:
  - *Silent skip (rejected)*: Log the conflict and do nothing. Hides details from the operator.
  - *Wait/Queue (rejected)*: Queue the task until the active backup finishes. Can lead to backlog cascades if a backup hangs.
  - *Rejected job record (chosen)*: Create a backup job record in the database immediately with status `rejected` and an error message about the concurrency conflict. Displays the reason clearly in the dashboard history. Note: `rejected` conflict records (with `failure_reason: 'concurrency_conflict'`) apply to scheduled Triggers; manual Triggers return `409 Conflict` with the active `job_id` without inserting a `rejected` row.

- **Scheduled Verification target and fallback**:
  - *Latest successful job only (rejected)*: Verify only the most recent successful job. If it fails, stop.
  - *Limit-bounded fallback loop (chosen)*: Verify the latest successful job. If it fails, automatically check preceding successful jobs up to $N = 3$ to find the most recent valid backup.

## Consequences

- The project Makefile is updated with a `dev-scheduler` target, and `make dev` runs both the backend, frontend, and scheduler in parallel.
- A new CLI entry point `src/scheduler.ts` runs the stateless minute-tick loop.
- The `backup_jobs` table's `triggered_by` column constraint is updated to include `'scheduled'`.
- SQLite database tables are reset during development to accommodate the check constraint change.

## Addendum — Persisted Catch-Up Across Restarts (2026-11-25)

Keeping `lastProcessedMinute` strictly in memory caused scheduled `Backup Schedule` runs to be silently dropped whenever the scheduler restarted during a scheduled minute. We now persist `last_processed_minute` on the `scheduler` row of `process_heartbeats` and replay missed `Backup Schedule` minutes across restarts up to `SCHEDULER_MAX_CATCHUP_MINUTES` (default `60`).

- **Per-Project deduplication:** Within a catch-up tick, each Project is triggered at most once even if its cron matched multiple missed minutes (preventing `concurrency_conflict` storms).
- **First boot & long downtime:** When `last_processed_minute` is `NULL`, only the current minute is processed. Downtime longer than the catch-up cap does not replay older misses; `Overdue Backup` alerts cover those instead.
- **Verification Schedule unchanged:** Scheduled `Backup File Verification` continues without catch-up replay.

# Backup Observability & Resilience (Alerts, Persisted Catch-Up, Verification Health)

Status: ready-for-agent

## Problem Statement

An operator running MeeAtWork in unattended production faces three silent failure modes in Backup Monitoring:

1. **Silent failures (no Backup Alerts):** When a Backup Job fails, a scheduled Trigger is rejected by a target Project, a scheduled Backup File Verification fails, or a Project becomes an Overdue Backup, nothing notifies the operator. Failures go unnoticed until someone manually opens the dashboard.
2. **Dropped scheduled backups on restart:** The scheduler keeps its last processed minute only in memory. If the scheduler container restarts or redeploys during a scheduled minute, that Project's Backup Schedule run is silently skipped.
3. **Invisible verification failures:** A Project's Overdue Backup status and summaries only check the recency of its last successful Backup Job. If a Backup File Verification later detects that the latest backup file is missing or corrupted on its Storage Target, the Project still looks healthy on the Backup Dashboard, Project Hub, and Project Backups tab unless the operator drills into an individual job's detail dialog.

## Solution

Make backup failures loud, visible, and resilient across restarts without expanding into a full multi-channel alerting platform:

1. **Persisted Scheduler Catch-Up (amending ADR-0011):** Persist the scheduler's last processed minute in SQLite so missed Backup Schedule minutes are replayed across restarts up to a configurable cap (default 60 minutes), triggering each affected Project at most once per catch-up window.
2. **Verification Health Visibility:** Derive each Project's verification health from the most recent Backup File Verification of its latest successful Backup Job—kept distinct from Overdue Backup—and surface failed verifications prominently on the Backup Dashboard, Project Hub (Project Cards and Table), and Project Backups tab.
3. **Backup Alert Webhook:** Emit failure-only outbound Backup Alerts to a globally configured webhook URL whenever a Backup Job fails (excluding operator cancellation), a scheduled Trigger is rejected by the target, a scheduled Backup File Verification fails, or a Project enters an Overdue Backup state (with persisted cooldown deduplication so overdue projects remind at most once per 24 hours).

## User Stories

### Persisted Scheduler Catch-Up

1. As an operator, I want the scheduler to persist the last minute it processed in the database, so that restarting or redeploying the scheduler container does not silently skip a Project's Backup Schedule.
2. As an operator, I want missed Backup Schedule minutes to be replayed up to a configurable maximum window (default 60 minutes), so that short maintenance windows and container restarts still run missed backups without firing days-old jobs after extended downtime.
3. As an operator, I want a Project whose Backup Schedule matched multiple missed minutes during a catch-up window to be Triggered at most once per catch-up tick, so that frequent schedules do not generate noisy concurrency-conflict rejected Backup Jobs.
4. As an operator, I want a Project whose Backup Schedule matches both a missed minute and the current minute in the same tick to be Triggered only once, so that catch-up never races with the current minute.
5. As an operator, I want a fresh installation or first boot after migration (with no recorded last processed minute) to evaluate only the current minute, so that newly deployed schedulers do not retroactively trigger historical schedules.
6. As an operator, I want downtime longer than the catch-up window to skip older missed runs and rely on Overdue Backup detection instead, so that stale backups do not pile up unexpectedly after a long outage.
7. As an operator, I want scheduled Backup File Verification to remain non-catch-up, so that restarts do not trigger bursts of redundant verification checks.
8. As an operator, I want to configure the catch-up cap via an environment variable, so that I can tune recovery behavior per deployment without changing code.

### Verification Health Visibility

9. As an operator, I want each Project's verification health to reflect the most recent Backup File Verification of its latest successful Backup Job, so that I always know whether my most recent recoverable backup is intact.
10. As an operator, I want a Project's verification health to be marked failed when its latest successful Backup Job fails verification even if an older fallback Backup Job passes during scheduled verification, so that a broken latest backup is never masked by an older archive.
11. As an operator, I want a Project's verification health to return to healthy when I fix the underlying storage issue and a subsequent manual Backup File Verification on that Backup Job passes, so that resolved problems clear immediately.
12. As an operator, I want a Project's verification health to return to healthy when a new successful Backup Job completes and passes its automatic completion verification, so that fresh verified backups supersede older verification failures.
13. As an operator, I want a Project with no successful Backup Job or a legacy successful Backup Job with no verification records to show as unverified rather than failed, so that I do not see false alarms.
14. As an operator, I want Overdue Backup to remain strictly about backup recency and separate from verification failure, so that I can immediately distinguish "backup did not run" from "backup file is missing or corrupted".
15. As an operator, I want the Backup Dashboard to display a prominent banner listing all active Projects whose latest successful Backup Job failed verification, so that I can spot broken backups at a glance.
16. As an operator, I want the Project Hub's Project Card to show a destructive verification-failed badge alongside any Overdue Backup badge, so that broken backups are visible while browsing All Projects.
17. As an operator, I want the Project Hub's Table view to indicate verification failure in the Backup column, so that operators using the Table Display Style have the same visibility as Wide Card users.
18. As an operator, I want the Project Backups tab to show a warning banner when the Project's latest successful Backup Job failed verification, so that I see the issue immediately when opening a Project's backup history.
19. As an operator, I want archived Projects to be excluded from dashboard verification-failure alerts, so that paused Projects do not clutter active monitoring views.

### Backup Alerts

20. As an operator, I want to configure a single global Backup Alert webhook URL via environment variable, so that I can route alerts to ntfy, Gotify, Slack/Discord relays, or custom automation without managing extra UI state.
21. As an operator, I want Backup Alerts to be silently disabled when the webhook URL is not configured, so that local development and opt-out deployments work without errors or noise.
22. As an operator, I want to configure an optional Bearer authentication token for the alert webhook via environment variable, so that my alert receiver can reject unauthorized requests.
23. As an operator, I want the operator-configured alert webhook URL to be exempt from SSRF private-network blocking, so that I can send alerts to self-hosted receivers running on localhost, Docker networks, or a private LAN.
24. As an operator, I want a Backup Alert to fire whenever a Backup Job fails due to client-reported error, startup timeout, lease expiration, or completion verification failure, so that I learn about failed backups immediately.
25. As an operator, I want operator-initiated Backup Job cancellations to NOT fire a Backup Alert, so that intentional cancellations do not create false alarms.
26. As an operator, I want a Backup Alert to fire when a scheduled Trigger is rejected because the target Project is unreachable or returned an HTTP error, so that I know when scheduled triggers are failing to reach a Project.
27. As an operator, I want scheduled concurrency-conflict rejections and manual Trigger errors (which I already see synchronously in the UI) to NOT fire a Backup Alert, so that alerts stay high-signal.
28. As an operator, I want a Backup Alert to fire when a scheduled Backup File Verification fails across all checked Backup Jobs in its fallback loop, so that I am notified if storage corruption or deletion breaks my verified backups.
29. As an operator, I want a Backup Alert to fire when an active Project enters an Overdue Backup state during a scheduler tick, so that I am notified even when a self-reporting Project silently stops running.
30. As an operator, I want Overdue Backup alerts to be deduplicated in SQLite with a configurable reminder cooldown (default 24 hours), so that an overdue Project reminds me daily instead of spamming every minute and survives scheduler restarts.
31. As an operator, I want a Project's overdue alert cooldown state to reset automatically once a new successful Backup Job completes, so that a future overdue episode alerts immediately rather than waiting for an old cooldown.
32. As an operator, I want Backup Alerts to be failure-only (no recovery webhooks), so that my notification channel stays quiet and focused on actionable problems.
33. As an operator, I want every Backup Alert JSON payload to include a top-level human-readable summary message alongside structured metadata (event type, severity, timestamp, Project identity, and event-specific details), so that both simple notification relays and structured consumers work out of the box.
34. As an operator, I want Backup Alert delivery to be best-effort and non-blocking with a short timeout (10 seconds) and one quick retry on network or 5xx errors, so that a down notification receiver never delays or fails Backup Jobs or scheduler ticks.
35. As an operator, I want Backup Alert delivery failures to be logged as warnings, so that I can diagnose broken webhook configurations in server or scheduler logs.

## Implementation Decisions

### 1. Persisted Scheduler Catch-Up (Slice 1)

- **Schema:** Extend the existing process heartbeat table with a nullable column storing the last processed minute timestamp (ISO-8601 UTC string floored to the minute) for the scheduler row.
- **Configuration:** Add a positive-integer environment variable `SCHEDULER_MAX_CATCHUP_MINUTES` (default `60`), validated on startup and mirrored across environment examples, test config, and Docker Compose files.
- **Tick hydration & replay:** When the backup-trigger tick begins and the in-memory last processed minute is unset, hydrate it from the persisted scheduler heartbeat row. If still absent, process only the current minute. Otherwise compute the missed minutes up to `SCHEDULER_MAX_CATCHUP_MINUTES`, collect the unique set of active Projects whose Backup Schedule matches at least one minute in the window, and Trigger each matched Project at most once during that tick. Persist the new last processed minute alongside the heartbeat update when the tick succeeds.
- **ADR alignment:** Record the decision as an addendum to ADR-0011 (already captured). Scheduled Backup File Verification continues running under its independent overlap guard without catch-up replay.

### 2. Verification Health Visibility (Slice 2)

- **Derived domain rule:** Keep Overdue Backup strictly defined by backup recency. Derive verification health per Project from the single most recent Backup File Verification record belonging to that Project's latest successful Backup Job:
  - `'success'` if that verification passed
  - `'failed'` if that verification failed
  - `null` if the Project has no successful Backup Job or that job has no verification records
- **Backend contracts:**
  - Extend the backup summary returned for Project Hub with `lastVerificationStatus` (`'success' | 'failed' | null`) and `lastVerifiedAt` (`string | null`).
  - Extend the Backup Dashboard stats response with `verification_failed_projects` (array of `{ id, name, key, job_id, verified_at, error_message }` for active, non-archived Projects whose derived verification health is `'failed'`).
- **Frontend presentation:**
  - Backup Dashboard: render a destructive alert banner for `verification_failed_projects` alongside the existing Overdue Backup banner.
  - Project Hub: render a destructive "Verification Failed" badge on Project Cards (alongside any Overdue Backup badge) and reflect verification failure in the Projects Table Backup column.
  - Project Backups tab: render a warning banner when the Project's latest successful Backup Job failed verification, linking or guiding the operator to inspect or re-verify.

### 3. Backup Alert Webhook (Slice 3)

- **Configuration:** Add environment variables validated in backend config and mirrored in env examples and Docker Compose:
  - `BACKUP_ALERT_WEBHOOK_URL` (optional HTTP/HTTPS URL; when unset/empty, alerting is a no-op)
  - `BACKUP_ALERT_WEBHOOK_TOKEN` (optional secret sent as `Authorization: Bearer <token>`)
  - `BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS` (positive integer, default `24`)
- **Schema:** Add a `backup_alert_state` table keyed by `(project_id, alert_type)` storing `last_sent_at` (with foreign key cascade on Project deletion) to track persisted deduplication/cooldown state across restarts.
- **Alert notifier module:** Create a cohesive notifier inside the backup domain that formats the JSON payload and performs best-effort delivery:
  - Structured payload: `{ event, severity: 'error' | 'warning', timestamp, message, project: { id, name, key }, job?, verification?, overdue? }`
  - Event types: `backup_job_failed`, `scheduled_trigger_rejected`, `verification_failed`, `backup_overdue`
  - Transport: direct `fetch` POST (explicitly exempt from the SSRF guard because the URL is operator-configured via environment variable), `Content-Type: application/json`, optional `Authorization: Bearer <token>`, 10-second timeout per attempt, 1 retry after a short delay (~1 second) on network error or HTTP 5xx, never throwing to callers and logging warnings on final failure.
- **Emission points:**
  - Backup Job lifecycle completion: emit `backup_job_failed` when reporting `failed` or when completion verification marks a job `failed` (`failure_reason` in `client_reported`, `verification_failed`). When a job transitions to `success`, clear any `overdue` row in `backup_alert_state` for that Project.
  - Expired job sweep (both API-triggered and scheduler-triggered): emit `backup_job_failed` for each job transitioned to `failed` with `startup_timeout` or `lease_expired`.
  - Scheduled Trigger dispatch: emit `scheduled_trigger_rejected` when a scheduled Trigger fails dispatch (`failure_reason: 'trigger_rejected'`). Do not emit for manual Triggers, `concurrency_conflict`, or operator `cancelled` jobs.
  - Scheduled Backup File Verification: emit `verification_failed` when a scheduled verification run checks at least one Backup Job and all checked jobs fail.
  - Scheduler tick overdue evaluation: after sweeping expired jobs and processing triggers, evaluate active Projects for Overdue Backup; for each overdue Project whose `backup_alert_state` has no `overdue` entry or whose `last_sent_at` is older than `BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS`, emit `backup_overdue` and upsert `last_sent_at`. For Projects that are no longer overdue, clear stale `overdue` state.
- **Glossary alignment:** Use the canonical term **Backup Alert** (already added to `GLOSSARY.md`).

### Delivery Breakdown

Implement as three sequential, independently verifiable tickets/commits in order:
1. Persisted scheduler catch-up
2. Verification health visibility (backend + frontend)
3. Backup Alert webhook + cooldown state

## Testing Decisions

### Testing Philosophy

Tests verify observable external behavior at the highest practical seam rather than internal helper details or SQL structure. Each test sets up real state in the shared SQLite test database (or fixture props for frontend views), invokes the public boundary, and asserts HTTP responses, persisted state transitions, rendered UI indicators, or outbound webhook calls.

### Seams & Modules Under Test

1. **HTTP API seam (`buildApp()` + `supertest` + real SQLite):**
   - Covers Backup Dashboard (`verification_failed_projects`), Project Hub summaries (`lastVerificationStatus`, `lastVerifiedAt`), and Backup Job lifecycle transitions (`result`, `cancel`, `trigger`) triggering or suppressing Backup Alerts.
   - Prior art: existing backup dashboard, backup jobs lifecycle/result, and project-hub route integration tests.
2. **Scheduler tick seam (`runSchedulerTick`, `runVerificationTick`, `resetSchedulerState` + real SQLite):**
   - Simulates scheduler restarts by resetting in-memory scheduler state while preserving SQLite `process_heartbeats`.
   - Covers persisted catch-up across restarts, cap enforcement (`SCHEDULER_MAX_CATCHUP_MINUTES`), per-Project deduplication across multiple missed minutes, `NULL` first-boot behavior, expired-lease sweep alerts, scheduled verification failure alerts, and Overdue Backup alert emission + 24h cooldown + reset on new success.
   - Prior art: existing scheduler resilience and scheduler cron integration tests.
3. **Outbound HTTP seam (`vi.stubGlobal('fetch', ...)`):**
   - Covers Backup Alert payload shape, `Authorization: Bearer` header, no-op when webhook URL is unset, retry-once behavior on 5xx/network error, timeout handling, and non-blocking failure logging.
   - Prior art: existing outbound trigger sender tests.
4. **Frontend view seam (Vitest + React Testing Library):**
   - Covers Backup Dashboard verification-failed banner, Project Hub Project Card badge and Table indicator, and Project Backups tab warning banner across `success`, `failed`, and `null` verification states, verifying independence from Overdue Backup.
   - Prior art: existing backup dashboard and project-hub component tests.

## Out of Scope

- Backup retention and artifact/row pruning policies (tracked separately)
- Automated self-backup of the manager SQLite database and `BETTER_AUTH_SECRET` rotation tooling (tracked separately)
- DB-backed Notification Channel CRUD UI, per-Project alert routing, or provider-specific formatters (Slack Block Kit, Discord embeds, SMTP email)
- Recovery / resolved Backup Alert webhooks when a Project returns to healthy
- Dead-scheduler watchdog inside the Express API process (external monitoring of `/api/health` remains the mechanism)
- Catch-up replay for Verification Schedules across restarts
- Changing Overdue Backup recency math to disqualify failed verifications

## Further Notes

- Canonical glossary term **Backup Alert** is already recorded in `GLOSSARY.md`.
- Scheduler catch-up persistence is already recorded as an addendum to ADR-0011.
- All new environment variables must be mirrored in backend config, `.env.example`, `.env.test`, and both Docker Compose production/full files.

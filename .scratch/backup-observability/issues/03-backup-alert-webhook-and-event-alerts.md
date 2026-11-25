# 03: Backup Alert webhook & event-driven failure alerts

**What to build:** Add an environment-configured global Backup Alert webhook and emit failure-only Backup Alerts whenever a Backup Job fails (excluding operator cancellation), a scheduled Trigger is rejected by the target Project, or a scheduled Backup File Verification fails across all checked jobs. Delivery is best-effort and non-blocking so an unreachable webhook receiver never breaks Backup Jobs or scheduler ticks.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `BACKUP_ALERT_WEBHOOK_URL` (optional valid HTTP/HTTPS URL) and `BACKUP_ALERT_WEBHOOK_TOKEN` (optional Bearer token) are validated at backend config startup and mirrored across environment examples, test config, and Docker Compose files
- [ ] When `BACKUP_ALERT_WEBHOOK_URL` is unset or empty, Backup Alert emission is a silent no-op
- [ ] Outbound Backup Alert requests are exempt from the SSRF private-network guard, send `Content-Type: application/json`, include `Authorization: Bearer <token>` when `BACKUP_ALERT_WEBHOOK_TOKEN` is configured, and enforce a 10-second timeout per attempt
- [ ] Delivery retries once after a short delay on network errors or HTTP 5xx responses, logs a warning on final failure, and never throws or fails the calling Backup Job or scheduler tick
- [ ] Every Backup Alert JSON payload includes a top-level human-readable `message` alongside `{ event, severity, timestamp, project: { id, name, key } }` and event-specific metadata (`job` or `verification`)
- [ ] `backup_job_failed` Backup Alert is emitted when a Backup Job transitions to `failed` via `client_reported`, `verification_failed`, `startup_timeout`, or `lease_expired` (both API-triggered and scheduler-triggered sweeps)
- [ ] Operator-initiated Backup Job cancellations (`cancelled`) do not emit a Backup Alert
- [ ] `scheduled_trigger_rejected` Backup Alert is emitted when a scheduled Trigger fails dispatch (`trigger_rejected`), and is not emitted for manual Triggers or `concurrency_conflict` rejections
- [ ] `verification_failed` Backup Alert is emitted when a scheduled Backup File Verification checks at least one Backup Job and all checked jobs fail
- [ ] HTTP API, scheduler, and `fetch`-stubbed tests verify payload shape, Bearer header, no-op when unconfigured, retry-once and non-blocking error handling, and alert emission/suppression across all lifecycle and verification paths

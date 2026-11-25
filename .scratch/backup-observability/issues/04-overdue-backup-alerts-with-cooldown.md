# 04: Overdue Backup alerts with persisted cooldown

**What to build:** Evaluate active Projects for Overdue Backup on scheduler ticks and emit `backup_overdue` Backup Alerts deduplicated via persisted SQLite cooldown state (default 24 hours) so operators receive a prompt alert when a Project becomes overdue and a daily reminder while it remains overdue, surviving scheduler restarts and resetting automatically once a new successful Backup Job completes.

**Blocked by:** 01: Persisted scheduler catch-up across restarts, 03: Backup Alert webhook & event-driven failure alerts

**Status:** ready-for-agent

- [ ] Database initialization idempotently creates the `backup_alert_state` table keyed by `(project_id, alert_type)` storing `last_sent_at`, with foreign-key cascade deletion when a Project is permanently deleted
- [ ] `BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS` (positive integer, default `24`) is validated at backend config startup and mirrored across environment examples, test config, and Docker Compose files
- [ ] During the scheduler backup tick (after sweeping expired jobs and processing triggers), active non-archived Projects with a Backup Schedule or Expected Backup Interval are evaluated for Overdue Backup
- [ ] When an active Project is an Overdue Backup and has no `overdue` alert state or its `last_sent_at` is older than `BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS`, a `backup_overdue` Backup Alert (including `overdue_since` and human-readable `message`) is emitted and `last_sent_at` is upserted
- [ ] Subsequent ticks within the cooldown window do not emit duplicate `backup_overdue` Backup Alerts, including across simulated scheduler restarts
- [ ] When a Project transitions back to not overdue (either on a new `success` Backup Job completion or during scheduler evaluation), its `overdue` row in `backup_alert_state` is cleared without emitting a recovery webhook
- [ ] Scheduler and Backup Job lifecycle tests verify initial overdue alert emission, cooldown suppression across restarts, reminder emission after cooldown elapses, and automatic cooldown reset after a new `success` Backup Job

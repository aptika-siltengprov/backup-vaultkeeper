# 09: Surface derived Overdue Backup indicators across summaries and UI

**What to build:** Operators immediately spot active **Project**s whose backups have silently stopped via a derived **Overdue Backup** indicator driven by **Backup Schedule** or an optional **Expected Backup Interval**.

**Blocked by:** 01: Complete the `project_id` cutover for Backup Jobs and scheduled verification; 02: Standardize Backup Schedule and Verification Schedule evaluation on UTC

**Status:** ready-for-agent

- [ ] An append-only migration adds nullable `expected_backup_interval_hours` to `projects`; API CRUD validation requires positive numbers when set and exposes the setting in backup configuration forms.
- [ ] Pure domain logic derives **Overdue Backup** dynamically (never persisted or inserting synthetic **Backup Job**s): uses UTC **Backup Schedule** cadence when set, falls back to **Expected Backup Interval**, returns not overdue/not applicable when neither is configured or the **Project** is archived, and triggers when no `success` job completed within `interval + max(15 minutes, 25% of interval)`.
- [ ] Project backup summaries and Backup Dashboard payloads include `overdue` and `overdue_since` fields, excluding archived **Project**s.
- [ ] **Project Card**s, the **Project Hub** Backups tab, and the Backup Dashboard render a clear **Overdue Backup** badge/indicator when overdue.
- [ ] Pure domain tests cover cron-derived intervals, hour-based intervals, exact grace boundaries, and archived/unconfigured cases; HTTP API and frontend UI tests verify persistence, summary payloads, and rendered Overdue indicators.

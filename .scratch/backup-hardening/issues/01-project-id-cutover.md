# 01: Complete the `project_id` cutover for Backup Jobs and scheduled verification

**What to build:** Scheduled **Backup File Verification**, job history listings, backup summaries, and Backup Dashboard views work reliably for unified **Project**s without leaking archived **Project**s or finding zero jobs due to legacy `app_id` filtering.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] An append-only database migration idempotently backfills missing `project_id` values on existing **Backup Job** records from `app_id` wherever a matching **Project** exists.
- [ ] Scheduled **Backup File Verification**, **Backup Job** listing, backup summary queries, and Backup Dashboard queries filter and join solely on `project_id` (not `app_id`) and exclude archived **Project**s (`archived_at IS NOT NULL`).
- [ ] Scheduled **Backup File Verification** verifies the latest successful **Backup Job** (with existing fallback bounds) for a unified **Project** whose jobs have null `app_id`.
- [ ] Backup Dashboard responses populate **Project** identity without null legacy `app_name` values and omit archived **Project**s.
- [ ] Migration tests prove backfill behavior and idempotency on rerun; scheduler tick and HTTP API tests prove scheduled verification execution and archived-**Project** exclusion.

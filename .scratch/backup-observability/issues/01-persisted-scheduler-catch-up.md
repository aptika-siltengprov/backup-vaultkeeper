# 01: Persisted scheduler catch-up across restarts

**What to build:** Persist the scheduler's last processed minute in SQLite so that restarting or redeploying the scheduler container replays missed Backup Schedule runs up to a configurable cap (default 60 minutes) without skipping scheduled backups or storming Projects with duplicate concurrency-conflict rejections. First boot with no recorded minute processes only the current minute, downtime beyond the cap skips older misses (left to Overdue Backup detection), and Verification Schedules remain non-catch-up.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Database initialization idempotently adds a nullable `last_processed_minute` column to the process heartbeats table
- [ ] `SCHEDULER_MAX_CATCHUP_MINUTES` (positive integer, default `60`) is validated at backend config startup and mirrored across environment examples, test config, and Docker Compose files
- [ ] On a scheduler tick, when in-memory last processed minute is unset, the scheduler hydrates it from the persisted scheduler heartbeat row
- [ ] When no persisted `last_processed_minute` exists (fresh install or first boot after migration), the tick processes only the current minute with no retroactive catch-up
- [ ] When missed minutes exist, the scheduler evaluates missed Backup Schedule minutes up to `SCHEDULER_MAX_CATCHUP_MINUTES` and Triggers each matched active Project at most once per tick (even if its Backup Schedule matched multiple missed minutes or both a missed minute and the current minute)
- [ ] Downtime longer than `SCHEDULER_MAX_CATCHUP_MINUTES` only evaluates the capped window and does not replay older misses
- [ ] `last_processed_minute` is persisted on the scheduler heartbeat row when the tick completes successfully
- [ ] Scheduled Backup File Verification continues running under its separate overlap guard without catch-up replay
- [ ] Scheduler integration tests simulate process restarts (resetting in-memory state while keeping SQLite state) and verify persisted catch-up, cap enforcement, per-Project deduplication, and `NULL` first-boot behavior

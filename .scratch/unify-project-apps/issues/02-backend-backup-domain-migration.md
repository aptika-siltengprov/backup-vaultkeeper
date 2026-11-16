# 02: Backend — Backup Domain Migration to Shared `Project` & `Backup Key`

**What to build:** Migrate Backup Monitoring and the Backup/Verification cron scheduler from standalone `App` records and `App Key`s to the shared **Project** entity and **Backup Key**s (`backup_keys`), enforcing lazy webhook trigger guards and reversible **Archive** behavior across all backup operations.

**Blocked by:** 01: Backend — Unified `projects` Schema, Core `projects` Module, Shared Tags & Tasks Integration

**Status:** ready-for-agent

- [ ] Operators can create, list, and **Revoke** per-**Project** **Backup Key**s via `/api/projects/:projectId/backup-keys` (`GET`, `POST`, `DELETE /:keyId`) and audit all keys across active **Project**s via **Global Backup Keys** (`GET /api/backup-keys`, returning `project_id`, `project_name`, and `project_key`).
- [ ] The `requireBackupKey` authentication middleware validates `Authorization: Bearer <key>` against `backup_keys`, rejects revoked keys (`401`), rejects keys belonging to archived **Project**s (`403`), updates `last_used_at`, and attaches `req.projectId`.
- [ ] Manual and scheduled outbound **Trigger**s verify that the target **Project** is active (`archived_at IS NULL`) and has both a non-null `url` and a non-null `trigger_token_encrypted`, rejecting unconfigured or archived **Project**s with `400`.
- [ ] Client services authenticated with a valid **Backup Key** can push self-reported **Backup Job**s (`POST /api/backup-jobs/report`), fetch active job **Storage Target** credentials, and report job results even when the **Project** has no Backup webhook `url` configured; all **Backup Job** and Backup Dashboard payloads reference `project_id` and `project_name`.
- [ ] Archiving a **Project** atomically marks any in-flight (`triggered` or `in_progress`) **Backup Job** for that **Project** as `rejected` while keeping its **Backup Key**s and **Trigger Token** intact; unarchiving immediately restores **Backup Key** authentication and cron eligibility.
- [ ] The Backup and **Backup File Verification** cron scheduler (`listSchedulableProjects`) skips archived **Project**s and skips backup triggers for **Project**s without a configured `url` and **Trigger Token**, verified via HTTP API and scheduler integration tests.

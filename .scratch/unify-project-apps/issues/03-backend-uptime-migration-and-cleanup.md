# 03: Backend — Uptime Domain Migration to Shared `Project` & `Tag`, Legacy Cleanup & Unified Seed

**What to build:** Migrate Uptime Monitoring from standalone `uptime_projects` and `uptime_tags` to the shared **Project** and **Tag** tables, enforce **Project** archive guards across Uptime scheduling and mutations, remove retired legacy tables and routes, and unify seed data and client documentation.

**Blocked by:** 01: Backend — Unified `projects` Schema, Core `projects` Module, Shared Tags & Tasks Integration, 02: Backend — Backup Domain Migration to Shared `Project` & `Backup Key`

**Status:** ready-for-agent

- [ ] `GET /api/uptime/projects` and `GET /api/uptime/projects/:projectId` read active **Project**s (`archived_at IS NULL`) from the shared `projects` table, returning each **Project**'s `id`, `name`, `key`, `description`, `logo_url`, `tags`, `services_count`, `monitors_count`, nested **Service**s, and aggregate `health_state` computed from **Critical Monitor**s.
- [ ] Uptime **Monitor** tags (`uptime_monitor_tags`) reference the shared `tags` table, and `GET /api/uptime/tags` returns the unified tag list.
- [ ] Creating, updating, or deleting Uptime **Service**s or **Monitor**s under an archived **Project** is rejected with `400 Cannot modify an archived project until it is restored`.
- [ ] Archiving a **Project** deletes any pending check entries for its **Monitor**s from `uptime_check_queue`, and the 10-second Uptime scheduler (`executeUptimeTick`) skips enqueueing checks and stale-state transitions for **Monitor**s belonging to archived **Project**s until the **Project** is restored.
- [ ] Permanently deleting a **Project** cascades deletion to all of its Uptime **Service**s, **Monitor**s, check results, hourly metrics, and **Incident**s alongside its **Task**s and **Backup Job**s.
- [ ] Legacy tables (`apps`, `app_keys`, `app_tags`, `uptime_projects`, `uptime_tags`) and legacy `/api/apps` and `/api/app-keys` routes are removed, the mock/production seed script populates a unified set of **Project**s across Tasks, Backup, and Uptime, and `CLIENT.md` is updated to reflect **Project** and **Backup Key** terminology.

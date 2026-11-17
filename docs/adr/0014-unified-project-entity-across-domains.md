# Unified Project Entity Across Tasks, Backup, and Uptime

A single shared `Project` entity (`projects` table, owned by the `projects` core module) serves as the top-level organizational and operational unit across Task & Project Management, Backup Monitoring, and Uptime Monitoring, superseding the separate `apps`, `projects`, and `uptime_projects` tables from ADR-0012 and ADR-0013.

## Considered Options

- **Separate domain entities (`apps`, `projects`, `uptime_projects`) vs unified `Project` (`projects`)**:
  - *Separate entities (rejected / superseded)*: Forced operators managing the same software across tasks, backups, and uptime checks to duplicate identity records (`name`, `description`, icons, tags) in three places with conflicting deletion semantics.
  - *Unified `Project` (chosen)*: Every Project shares one core identity (`id`, `name`, immutable uppercase `key`, `description`, `overview_markdown`, `logo_path` with DiceBear Identicon fallback, and freeform `tags` shared with Uptime Monitors) and is immediately available in all three domains.
- **Mandatory vs nullable Backup configuration on `Project`**:
  - *Mandatory webhook URL & immediate Trigger Token at creation (rejected)*: Blocks creating Projects during planning or for Uptime-only targets that have no backup agent.
  - *Nullable Backup columns on `projects` with lazy Trigger Token generation (chosen)*: `url`, `default_storage_target_id`, `backup_schedule`, `verification_schedule`, and `trigger_token_*` are nullable on `projects`. Trigger Tokens are generated lazily when configuring Backup (or on explicit regenerate), outbound Triggers require `url` + Trigger Token, and self-reported Backup Jobs authenticate via `Backup Key` (`backup_keys`) even without a webhook `url`.
- **Irreversible Backup `Soft-delete` (`deleted_at`) vs unified reversible `Archive` (`archived_at`) + `Permanent Delete`**:
  - *Separate Backup `Soft-delete` (rejected)*: Incompatible with restoring archived Projects across domains.
  - *Reversible `Archive` + physical `Permanent Delete` (chosen)*: Archiving sets `archived_at`, hides the Project from active views, rejects in-flight Backup Jobs, clears pending Uptime check queue rows, pauses all schedules and `Backup Key` authentication, and makes the Project read-only while preserving credentials and Logo for instant restoration. `Permanent Delete` physically deletes the `projects` row (`ON DELETE CASCADE` across Tasks, Backup, and Uptime) and removes the Logo file.
- **Module boundary (`projects` inside `tasks` vs dedicated `projects` module)**:
  - *Keep `projects` in `tasks` (rejected)*: Would force `backup` and `uptime` to depend on `tasks`.
  - *Dedicated `projects` module (chosen)*: `apps/backend/src/modules/projects/` and `apps/frontend/src/features/projects/` own the shared Project identity and lifecycle, keeping `backup`, `tasks`, and `uptime` mutually independent and the module graph strictly acyclic.

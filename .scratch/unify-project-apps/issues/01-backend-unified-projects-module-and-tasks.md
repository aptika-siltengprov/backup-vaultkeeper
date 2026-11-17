# 01: Backend — Unified `projects` Schema, Core `projects` Module, Shared Tags & Tasks Integration

**What to build:** Establish the unified `projects`, `tags`, `project_tags`, and `backup_keys` database schema, provide the shared `projects` backend domain module and `/api/projects` REST endpoints (supporting core **Project** identity, **Logo** uploads, shared **Tag**s, nullable Backup configuration, lazy **Trigger Token** generation, reversible **Archive**, and **Permanent Delete**), and connect the Tasks domain to the shared **Project** model.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Database initialization defines the unified `projects` table (with unique case-insensitive `name`, unique immutable uppercase `key`, `description`, `overview_markdown`, `logo_path`, nullable Backup columns `url`, `trigger_token_hash`, `trigger_token_encrypted`, `default_storage_target_id`, `backup_schedule`, `verification_schedule`, monotonic `task_seq`, and `archived_at`), along with the shared `tags`, `project_tags`, and `backup_keys` tables.
- [ ] Authenticated operators can create, list (with `?includeArchived=true|false`), fetch by ID, update, and permanently delete **Project**s via `/api/projects` (`GET`, `POST`, `GET /:projectId`, `PATCH /:projectId`, `PUT /:projectId`, `DELETE /:projectId`), including multipart **Logo** image upload, `clearLogo` removal, and freeform **Tag** synchronization (`GET /api/projects/tags`).
- [ ] Creating a **Project** requires only `name` and `key` (2–6 uppercase alphanumeric characters starting with a letter, immutable after creation) and does not require a Backup `url` or generate a **Trigger Token** upfront.
- [ ] Saving a non-null Backup `url` (validated through the SSRF guard) on a **Project** that has no **Trigger Token** yet automatically generates and encrypts a **Trigger Token** and returns the plaintext `trigger_token` once in the update response; `POST /api/projects/:projectId/trigger-token/regenerate` explicitly rotates and returns a new `trigger_token` on any active **Project**.
- [ ] Archiving a **Project** (`archived: true`) sets `archived_at` while preserving its **Logo** and credentials, hides it from active listings and **My Focus**, and blocks any mutations to the **Project** or its child **Task**s and **Milestone**s with `400 Cannot modify an archived project until it is restored` until unarchived (`archived: false`).
- [ ] Permanently deleting a **Project** removes its uploaded **Logo** file from disk and cascades deletion to its **Task**s, **Subtask**s, and **Milestone**s without reusing its monotonic `KEY-number` sequence during its lifetime, verified through HTTP API integration tests.

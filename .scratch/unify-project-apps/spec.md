# Unified Project Entity Across Tasks, Backup Monitoring, and Uptime Monitoring

Status: ready-for-agent

## Problem Statement

As a self-hosted infrastructure operator and developer using MeeAtWork across Task & Project Management, Backup Monitoring, and Uptime Monitoring, I currently have to manage three separate top-level entity catalogs: Backup `App`s, Task `Project`s, and Uptime `Project`s. When I build and operate a single software system, I must create and maintain duplicate records for it in three places with inconsistent names, visual identities (uploaded **Logo** vs emoji vs text-only), identifiers (numeric ID vs uppercase **Project Key** vs URL slug), tagging systems, and incompatible deletion models (irreversible Backup Soft-delete vs reversible Task **Archive** vs immediate Uptime deletion). Conversely, when I create a **Project** during early planning, I am blocked from using a unified entity if Backup requires a mandatory webhook URL and forces a one-time **Trigger Token** modal upfront.

## Solution

Unify Backup `App`s, Task `Project`s, and Uptime `Project`s into a single shared **Project** entity (recorded in ADR-0014, superseding the domain-independence clauses of ADR-0012 and ADR-0013) owned by a dedicated `projects` core module and shared across all three domains.

Every **Project** has one canonical identity—a unique name, an immutable uppercase **Project Key** (used as the prefix for monotonic `KEY-number` **Task** IDs), an optional short description, an overview Markdown document, an uploaded **Logo** image with a deterministic DiceBear **Identicon** fallback (retiring project emojis and Uptime URL slugs), and freeform **Tag**s shared with Uptime **Monitor**s (while keeping color-coded **Task Label**s for **Task**s).

Every **Project** is immediately visible across Tasks, Backup Monitoring, and Uptime Monitoring without per-domain feature flags:
- **Backup configuration is optional and lazy**: Backup webhook URL, **Default Storage Target**, **Backup Schedule**, **Verification Schedule**, and **Trigger Token** are nullable on the **Project** record. Creating a **Project** never forces a one-time **Trigger Token** modal; **Trigger Token**s are generated lazily when configuring a Backup webhook URL or via an explicit regenerate action. Outbound manual and scheduled **Trigger**s require a configured webhook URL and **Trigger Token**, whereas self-reported **Backup Job**s authenticate via a **Backup Key** (renamed from `App Key`, with **Global Backup Keys** replacing `Global App Keys`) even when no webhook URL is configured.
- **Unified Lifecycle (`Archive` + `Permanent Delete`)**: All three domains standardize on reversible **Archive** (`Project State`: `active` or `archived`) and physical **Permanent Delete**, retiring Backup's separate `status` flag and irreversible Soft-delete on apps (while **Storage Target**s retain their existing `Status` and `Soft-delete` behavior). Archiving a **Project** hides it from active views across all three domains, rejects any in-flight (`triggered` or `in_progress`) **Backup Job**s, clears pending Uptime check queue entries, pauses all scheduled **Backup Schedule**s, **Verification Schedule**s, and Uptime **Monitor** checks, blocks **Backup Key** authentication, and makes the **Project** and its child domain records read-only—while preserving all credentials, **Backup Key**s, **Trigger Token**, and **Logo** so unarchiving restores full operation immediately. **Permanent Delete** physically removes the **Project** and cascades across its **Task**s, **Milestone**s, **Backup Key**s, **Backup Job**s, **Backup File Verification**s, and Uptime **Service**s, **Monitor**s, and **Incident**s, and deletes its **Logo** file from disk.
- **Focused Domain Views**: The sidebar retains its **Backups**, **Uptime**, and **Tasks & Projects** sections—all backed by the same shared **Project** catalog, a single shared **Project Modal** for core identity, a dedicated **Backup Configuration Dialog** in the Backups view, and a unified **Archived** page.

## User Stories

### Core Project Identity & Visuals

1. As an operator, I want to create a **Project** with a unique name and an immutable uppercase **Project Key** (auto-suggested from the name, e.g. `MEE`), so that the same **Project** is immediately available across Task Management, Backup Monitoring, and Uptime Monitoring.
2. As an operator, I want to optionally provide a short description, an uploaded **Logo** image (PNG, JPG, WebP, or SVG up to 500KB), and freeform **Tag**s when creating or editing a **Project**, so that my **Project** has rich metadata across all views.
3. As an operator, I want any **Project** without an uploaded **Logo** to automatically display a deterministic DiceBear **Identicon** seeded from the **Project**'s name across the sidebar, Tasks, Backups, and Uptime views, so that every **Project** has a consistent visual identity without needing an emoji picker.
4. As an operator, I want to replace or clear a **Project**'s uploaded **Logo** when editing the **Project**, so that clearing the **Logo** deletes the old image file and reverts the **Project** to its **Identicon** fallback.
5. As an operator, I want the **Project Key** to be validated as 2–6 uppercase alphanumeric characters starting with a letter and locked against modification after creation, so that `KEY-number` **Task** IDs remain permanent and stable.
6. As an operator, I want Uptime **Project** detail pages to route by numeric **Project** ID rather than a separate URL slug, so that routing is consistent across Tasks, Backups, and Uptime.
7. As an operator, I want to edit a **Project**'s Markdown overview document in the Tasks Overview tab, so that long-form documentation is stored alongside the shared **Project**.

### Shared Tags vs Task Labels & Backup Key Labels

8. As an operator, I want to attach freeform **Tag**s to both **Project**s and Uptime **Monitor**s backed by a single shared tag catalog, so that tag autocomplete and filtering use one unified vocabulary across **Project**s and **Monitor**s.
9. As an operator, I want color-coded **Task Label**s on **Task**s and human-assigned **Label**s on **Backup Key**s to remain distinct from freeform **Tag**s, so that task workflow badges and key identifiers keep their specialized constraints.

### Lazy Backup Configuration, Trigger Tokens & Backup Keys

10. As an operator, I want to create a **Project** from the sidebar, Tasks view, Backups view, or Uptime view without being forced to enter a Backup webhook URL or acknowledge a one-time **Trigger Token** modal, so that planning-only and Uptime-only **Project**s have zero backup setup friction.
11. As an operator, I want to open a dedicated **Backup Configuration Dialog** for any **Project** in the Backups section to configure or clear its webhook URL, **Default Storage Target**, **Backup Schedule** (cron), and **Verification Schedule** (cron), so that backup orchestration settings are managed cleanly when needed.
12. As an operator, I want a **Project**'s **Trigger Token** to be generated automatically the first time a Backup webhook URL is saved on that **Project** (when no **Trigger Token** exists yet) and displayed once in a copyable modal, so that I receive the secret token at the exact moment I configure outbound triggers.
13. As an operator, I want to manually generate or regenerate a **Project**'s **Trigger Token** at any time from the Backups **Project** detail view (invalidating any previous token and showing the new token once), so that I can provision or rotate webhook credentials on demand.
14. As an operator, I want manual and scheduled **Trigger**s to be rejected with a clear validation error (`400`) if the **Project** does not have both a Backup webhook URL and a **Trigger Token** configured, so that the system never attempts outbound requests to unconfigured endpoints.
15. As an operator, I want the UI's manual **Trigger** button on a Backups **Project** page to be disabled (with an explanatory hint) when the **Project** has no Backup webhook URL configured, so that I know to configure the webhook URL first.
16. As an operator, I want to issue one or more named **Backup Key**s (shown once at creation, stored as a hash with a plaintext 8-character **Key prefix**, and individually revocable via **Revoke**) for any active **Project**, so that client backup scripts can authenticate API requests to the manager.
17. As an operator, I want a client service authenticated with a valid **Backup Key** to be able to push self-reported **Backup Job**s (`POST /api/backup-jobs/report`) even when the **Project** has no Backup webhook URL configured, so that push-only cron backup scripts work without needing an inbound webhook listener.
18. As an operator, I want a dedicated **Global Backup Keys** page in the Backups sidebar (`/backup-keys`) listing all **Backup Key**s across all active **Project**s with their parent **Project** name, **Label**, **Key prefix**, creation date, last-used timestamp, and revocation state, so that I can audit and **Revoke** keys in one place.

### Cross-Domain Participation (Tasks, Backups, Uptime)

19. As an operator, I want every active **Project** to appear in the Tasks sidebar section, the Backups **Project**s table (`/backups/projects`), and the Uptime **Project**s view (`/uptime/projects`), so that I can manage **Task**s, **Backup Job**s, and Uptime **Service**s/**Monitor**s for the same **Project** without recreating it.
20. As an operator, I want the Backups **Project**s page (`/backups/projects`) and detail page (`/backups/projects/$projectId`) to show each **Project**'s **Logo**/**Identicon**, name, **Project Key**, **Tag**s, webhook URL (or an "Unconfigured" indicator), **Default Storage Target**, **Backup Schedule**, **Verification Schedule**, **Backup Job** history, **Backup File Verification** results, and **Backup Key**s, so that I have full visibility into backup operations per **Project**.
21. As an operator, I want the Backup Dashboard (`/`) to summarize backup statistics and recent **Backup Job**s referencing **Project** names and links to `/backups/projects/$projectId`, so that dashboard navigation reflects the unified **Project** model.
22. As an operator, I want the Uptime **Project**s page (`/uptime/projects`) and detail page (`/uptime/projects/$projectId`) to display each active **Project** (with its **Logo**/**Identicon**, name, **Project Key**, description, **Service** count, **Monitor** count, and aggregate **Monitor State** driven by **Critical Monitor**s) and let me create, edit, and delete **Service**s and **Monitor**s under that **Project**, so that uptime monitoring operates directly on the shared **Project** catalog.
23. As an operator, I want the Tasks **Project** workspace (`/projects/$projectId`) to display the **Project**'s **Logo**/**Identicon**, name, **Project Key**, Board, Table, Overview, and **Milestone**s, and allow opening the shared **Project Modal** to edit the **Project**'s core identity, so that task management uses the same visual and identity model as Backups and Uptime.

### Unified Lifecycle: Reversible Archive & Permanent Delete

24. As an operator, I want to **Archive** an active **Project** from Tasks, Backups, or Uptime, setting its **Project State** to `archived`, so that inactive **Project**s are cleanly tucked away from all active views and schedules without losing historical data.
25. As an operator, I want archiving a **Project** to immediately hide it from the active Tasks sidebar, **My Focus**, `/backups/projects`, Backup Dashboard active counts, `/backup-keys`, and `/uptime/projects` (and Uptime Overview project cards), so that archived **Project**s do not clutter active operations.
26. As an operator, I want archiving a **Project** to immediately mark any in-flight (`triggered` or `in_progress`) **Backup Job** for that **Project** as `rejected` and delete any pending check entries for its **Monitor**s from the Uptime check queue, so that no background work continues running for an archived **Project**.
27. As an operator, I want the Backup cron scheduler, **Backup File Verification** scheduler, and Uptime 10-second check scheduler to skip all **Project**s whose **Project State** is `archived`, so that no new outbound backup triggers, file verifications, or uptime probes run while a **Project** is archived.
28. As an operator, I want **Backup Key** authentication (`requireBackupKey`) to reject requests (`403`) when the parent **Project** is `archived`, while keeping all **Backup Key**s, the **Trigger Token**, and the uploaded **Logo** intact on disk and in the database, so that archiving temporarily suspends API access without destroying credentials.
29. As an operator, I want any attempt to mutate an archived **Project**'s core identity, Backup configuration, **Backup Key**s, manual **Trigger**s, **Task**s, **Milestone**s, or Uptime **Service**s/**Monitor**s to be rejected with `400 Cannot modify an archived project until it is restored`, so that archived **Project**s remain strictly read-only until unarchived.
30. As an operator, I want to view all archived **Project**s on the unified `/archived` page and restore any archived **Project** back to `active`, immediately re-enabling its **Backup Key**s, **Trigger Token**, **Logo**, **Task**s, Uptime **Monitor** schedules, and Backup cron schedules without having to reconfigure credentials.
31. As an operator, I want to perform a **Permanent Delete** on a **Project** (from Tasks, Backups, Uptime, or `/archived`) after confirming a destructive dialog that explicitly warns that all **Task**s, **Subtask**s, **Milestone**s, **Backup Job**s, **Backup File Verification**s, **Backup Key**s, and Uptime **Service**s, **Monitor**s, and **Incident**s for that **Project** will be permanently removed, so that I can irreversibly purge a **Project** and its uploaded **Logo** file when needed.
32. As an operator, I want **Storage Target**s to retain their existing `Status` (`active`/`inactive`) and `Soft-delete` behavior (`deleted_at`), so that deleting a **Storage Target** preserves historical **Backup Job** references for active **Project**s.

## Implementation Decisions

### 1. Acyclic Module Architecture (`projects` Core Module)

- Introduce a dedicated **`projects`** core domain module on both backend and frontend (`modules/projects` and `features/projects`).
- **Dependency direction**: `backup`, `tasks`, and `uptime` import shared **Project** queries, types, and components exclusively from the public `projects` module barrel. `projects` never imports from `backup`, `tasks`, or `uptime` (except for atomic archive side-effects coordinated at the store transaction boundary), keeping `backup`, `tasks`, and `uptime` mutually independent and the domain dependency graph strictly acyclic.
- **Shared UI Modal**: `features/projects` exports the shared **Project Modal** used across the Sidebar (`+ New project`), Tasks **Project** header, Backups **Project**s page, and Uptime **Project**s page to create or edit core **Project** identity (`name`, immutable `key`, `description`, `logo` upload with DiceBear **Identicon** preview, and `tags`).

### 2. Unified Database Schema (Clean Table Rebuild)

Because the application is in early development, the database initialization service rebuilds the schema cleanly around the unified `projects`, `tags`, `project_tags`, and `backup_keys` tables (retiring `apps`, `app_keys`, `app_tags`, `uptime_projects`, and `uptime_tags`):

```sql
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  key TEXT NOT NULL UNIQUE,
  description TEXT,
  overview_markdown TEXT NOT NULL DEFAULT '',
  logo_path TEXT,
  url TEXT,
  trigger_token_hash TEXT,
  trigger_token_encrypted TEXT,
  default_storage_target_id INTEGER,
  backup_schedule TEXT,
  verification_schedule TEXT,
  task_seq INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (default_storage_target_id) REFERENCES storage_targets(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE IF NOT EXISTS project_tags (
  project_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (project_id, tag_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS backup_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  key_hash TEXT UNIQUE NOT NULL,
  key_prefix TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

- **Foreign key updates across domains**:
  - `backup_jobs`: replaces `app_id` with `project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE` (with index on `(project_id, triggered_at DESC)`).
  - `milestones` and `tasks`: continue referencing `projects(id) ON DELETE CASCADE`.
  - `uptime_services` and `uptime_monitors`: `project_id` references `projects(id) ON DELETE CASCADE`.
  - `uptime_monitor_tags`: `tag_id` references the shared `tags(id) ON DELETE CASCADE`.
- **Seed Data**: The production/mock seed script is unified so seeded **Project**s are populated with **Task**s, **Milestone**s, Backup configuration, **Backup Key**s, **Backup Job**s, and Uptime **Service**s, **Monitor**s, and **Incident**s against the same shared `projects` records.

### 3. Project Lifecycle & Archive Side-Effects

- **Archive (`archived: true`)**:
  - Sets `archived_at` to the current ISO timestamp (if not already set).
  - Within the same synchronous SQLite transaction:
    1. Marks any active (`triggered` or `in_progress`) **Backup Job**s for that `project_id` as `rejected` (with `error_message = 'Project archived'`).
    2. Deletes any `pending` rows in `uptime_check_queue` belonging to `uptime_monitors` for that `project_id`.
  - Preserves `logo_path`, `trigger_token_hash`, `trigger_token_encrypted`, and `backup_keys` intact so unarchiving (`archived: false`, setting `archived_at = NULL`) restores full operation without re-provisioning secrets.
- **Read-Only Guard While Archived**:
  - Any mutation to an archived **Project** (updating core fields or Backup config, regenerating its **Trigger Token**, creating/revoking **Backup Key**s, triggering a backup, creating/updating **Task**s or **Milestone**s, or creating/updating Uptime **Service**s or **Monitor**s) throws `400 Bad Request` (`Cannot modify an archived project until it is restored`). Only restoring (`archived: false`) or **Permanent Delete** (`DELETE /api/projects/:projectId`) is permitted while archived.
- **Permanent Delete (`DELETE /api/projects/:projectId`)**:
  - Deletes the **Project**'s uploaded **Logo** file from disk (if `logo_path` is set) and physically deletes the `projects` row, cascading across `project_tags`, `backup_keys`, `backup_jobs` (and `backup_file_verifications`), `tasks` (and `subtasks`, `task_label_assignments`), `milestones`, and `uptime_services` / `uptime_monitors` (and `uptime_check_queue`, `uptime_check_results`, `uptime_hourly_metrics`, `uptime_incidents`, `uptime_incident_events`).
- **Scheduler & Auth Guards**:
  - `requireBackupKey` middleware authenticates `Authorization: Bearer <key>` against `backup_keys`, verifies `revoked_at IS NULL`, checks that the parent `projects` row has `archived_at IS NULL` (returning `403` if archived), updates `last_used_at`, and attaches `req.projectId`.
  - `listSchedulableProjects` (Backup/Verification cron scheduler) queries `projects` where `archived_at IS NULL` and ` (backup_schedule IS NOT NULL OR verification_schedule IS NOT NULL)`. Scheduled backup triggers additionally require `url IS NOT NULL` and `trigger_token_encrypted IS NOT NULL`.
  - The Uptime 10-second scheduler (`executeUptimeTick`) joins `uptime_monitors` with `projects` and only enqueues monitors where `m.state != 'PAUSED'` and `p.archived_at IS NULL`.

### 4. Lazy Backup Configuration & Trigger Token Generation

- Creating a **Project** (`POST /api/projects`) accepts `name`, `key`, optional `description`, `overviewMarkdown`, `tags`, and optional multipart `logo` file. It does not require `url` and does not generate a **Trigger Token**.
- Updating Backup configuration on a **Project** (`PATCH /api/projects/:projectId/backup-config` or via `/api/projects/:projectId`) validates `url` (via the SSRF guard/URL validator when non-null), `default_storage_target_id` (must reference an active, non-deleted **Storage Target** when non-null), `backup_schedule`, and `verification_schedule`.
- If a non-null `url` is saved on a **Project** that currently has `trigger_token_encrypted IS NULL`, the backend automatically generates a new **Trigger Token** (storing `trigger_token_hash` and `trigger_token_encrypted`) and returns the plaintext `trigger_token` once in the response so the frontend displays the one-time token modal.
- `POST /api/projects/:projectId/trigger-token/regenerate` explicitly generates/rotates the **Trigger Token** on any active **Project** and returns `{ trigger_token }` once.
- Outbound manual and scheduled **Trigger**s verify that the **Project** is active (`archived_at IS NULL`), has a non-null `url`, and has a non-null `trigger_token_encrypted`; otherwise they throw `400 Bad Request`.

### 5. Backend API Contracts

- **Core Projects (`/api/projects`)**:
  - `GET /api/projects?includeArchived=true|false` — Lists **Project**s with core fields (`id`, `name`, `key`, `description`, `overviewMarkdown`, `logoPath`, `logoUrl`, `tags`, `archivedAt`, `createdAt`, `updatedAt`), task counts (`activeTaskCount`, `archivedTaskCount`), and Backup configuration summary (`url`, `hasTriggerToken`, `defaultStorageTargetId`, `defaultStorageTarget`, `backupSchedule`, `verificationSchedule`).
  - `GET /api/projects/tags` — Lists all freeform **Tag** names from `tags` (replaces both `/api/apps/tags` and `/api/uptime/tags`, with `/api/uptime/tags` aliasing the same store).
  - `POST /api/projects` — Multipart or JSON creation of a **Project** (`name`, `key`, optional `description`, `overviewMarkdown`, `tags`, `logo`).
  - `GET /api/projects/:projectId` — Fetches a single **Project** by ID.
  - `PATCH /api/projects/:projectId` (and `PUT /api/projects/:projectId`) — Multipart or JSON update of core fields (`name`, `description`, `overviewMarkdown`, `tags`, `logo`, `clearLogo`, `archived`) and/or Backup config (`url`, `defaultStorageTargetId`, `backupSchedule`, `verificationSchedule`). Returns `trigger_token` if a token was lazily generated on first `url` configuration.
  - `DELETE /api/projects/:projectId` — **Permanent Delete** of the **Project**.
  - `POST /api/projects/:projectId/trigger-token/regenerate` — Generates/regenerates the **Project**'s **Trigger Token**.
- **Backup Keys & Jobs (`/api/projects/:projectId/backup-keys`, `/api/backup-keys`, `/api/backup-jobs`)**:
  - `GET /api/projects/:projectId/backup-keys`, `POST /api/projects/:projectId/backup-keys`, `DELETE /api/projects/:projectId/backup-keys/:keyId` — Per-**Project** **Backup Key** listing, creation, and revocation.
  - `GET /api/backup-keys` — **Global Backup Keys** listing across all active **Project**s (includes `project_id`, `project_name`, `project_key`).
  - `/api/backup-jobs` — Accepts and returns `project_id` and `project_name` (replacing `app_id` and `app_name`).
- **Tasks (`/api/projects/:projectId/tasks`, `/api/projects/:projectId/milestones`)**:
  - Mounted under `/api/projects/:projectId/*` and guarded against mutations when the **Project** is archived.
- **Uptime (`/api/uptime/projects`, `/api/uptime/projects/:projectId`, `/api/uptime/projects/:projectId/services`)**:
  - `GET /api/uptime/projects` and `GET /api/uptime/projects/:projectId` read active **Project**s (`archived_at IS NULL`) from `projects`, enriched with `logo_url`, `key`, `tags`, `health_state`, `services_count`, `monitors_count`, and nested `services`.

### 6. Frontend Information Architecture & Components

- **Shared `features/projects` slice**:
  - Owns `Project` types/mappers, `/api/projects` client functions, `ProjectAvatar` component (renders uploaded **Logo** or DiceBear `voxel-bot` **Identicon** seeded by **Project** name), `ProjectModal` (create/edit `name`, `key`, `description`, `logo`, `tags`), and `DeleteProjectDialog` (cross-domain permanent delete warning).
- **Sidebar (`AppSidebar`)**:
  - **Backups**: `Dashboard` (`/`), `Projects` (`/backups/projects`), `Backup Keys` (`/backup-keys`), `Storage Targets` (`/storage-targets`), `Manage User` (`/users`).
  - **Uptime**: `Overview` (`/uptime`), `Projects` (`/uptime/projects`), `Monitors` (`/uptime/monitors`), `Incidents` (`/uptime/incidents`).
  - **Tasks & Projects**: `My Focus` (`/my-focus`), active **Project**s list (showing `ProjectAvatar` + `project.name`, linking to `/projects/$projectId`), `+` button opening the shared `ProjectModal`, and `Archived` (`/archived`).
- **Domain Views**:
  - `/backups/projects` & `/backups/projects/$projectId`: Replaces `/apps` and `/apps/$appId`. Shows all active **Project**s with their Backup status/config, lets operators create a **Project** (via shared `ProjectModal`), edit core identity (via `ProjectModal`), configure Backup webhook/schedules/target (via `BackupConfigDialog`), generate/regenerate the **Trigger Token**, manage **Backup Key**s, trigger backups, and **Archive** or **Permanent Delete** the **Project**.
  - `/uptime/projects` & `/uptime/projects/$projectId`: Routes by `$projectId` (replacing `$projectSlug`). Uses the shared `ProjectModal` for creating/editing **Project**s and supports **Archive** and **Permanent Delete** alongside **Service** and **Monitor** management.
  - `/projects/$projectId`: Tasks workspace (`Board`, `Table`, `Overview`, `Milestones`) with `ProjectAvatar` replacing `EmojiPicker` in the header and an Edit action opening the shared `ProjectModal`.
  - `/archived`: Lists all archived **Project**s (with `ProjectAvatar`, `key`, description, and **Restore** / **Permanent Delete** actions) alongside archived **Task**s.

## Testing Decisions

### What Makes a Good Test
Tests must assert observable external behavior at public boundaries (HTTP status codes, response payloads, persisted state transitions, and user-visible DOM rendering/interactions) without coupling to internal helper implementations.

### Testing Seams & Modules Under Test

1. **Backend HTTP API Seam (`buildApp()` + `supertest` against SQLite `data/test.db`)**:
   - **Modules tested**: `modules/projects`, `modules/backup`, `modules/tasks`, `modules/uptime`.
   - **Behaviors covered**:
     - Creating, listing, updating, and permanently deleting **Project**s via `/api/projects`, including `key` format/uniqueness/immutability, `logo` upload/removal, and shared `tags`.
     - Lazy **Trigger Token** generation on first `url` save and explicit `/trigger-token/regenerate`, plus outbound **Trigger** rejection when `url` is null.
     - **Backup Key** lifecycle (`/api/projects/:projectId/backup-keys` and `/api/backup-keys`) and self-reported **Backup Job**s via `requireBackupKey` with and without a webhook `url`.
     - Reversible **Archive** (`archived: true` / `false`): verifying that archiving marks in-flight **Backup Job**s as `rejected`, removes pending Uptime queue entries, hides the **Project** from active Backup/Uptime/Tasks listings, blocks `requireBackupKey` (`403`), blocks mutations across Tasks/Backup/Uptime (`400`), preserves **Logo** and credentials, and restores full operation on unarchive.
     - Cascading **Permanent Delete** removing child records across all three domains.
   - **Prior art**: Existing supertest route suites in `apps/backend/src/modules/{backup,tasks,uptime}/`.

2. **Backend Scheduler Seam (`listSchedulableProjects` & `executeUptimeTick` against SQLite)**:
   - **Modules tested**: `modules/backup` scheduler integration and `modules/uptime` scheduler service.
   - **Behaviors covered**: Skipping archived **Project**s (`archived_at IS NOT NULL`) and **Project**s without a configured Backup `url` during scheduled backup/verification ticks and 10-second Uptime check queueing, and resuming when unarchived.
   - **Prior art**: `scheduler.test.ts` and `uptime.test.ts`.

3. **Frontend Route & Feature Interaction Seam (Vitest + Testing Library + `jsdom` with mocked feature API clients)**:
   - **Modules tested**: `features/projects`, `features/backup`, `features/tasks`, `features/uptime`, and `_auth` routes (`/backups/projects`, `/backups/projects/$projectId`, `/backup-keys`, `/uptime/projects`, `/uptime/projects/$projectId`, `/projects/$projectId`, `/archived`).
   - **Behaviors covered**: Shared `ProjectModal` validation and auto-suggested **Project Key**, `BackupConfigDialog` and one-time **Trigger Token** display when first configuring a webhook `url`, `ProjectAvatar` **Logo**/**Identicon** rendering, and cross-domain **Archive** / **Permanent Delete** flows.
   - **Prior art**: `apps/frontend/src/routes/_auth/**/-*.test.tsx` and feature tests in `apps/frontend/src/features/`.

## Out of Scope

- **Legacy Data Migration for Pre-existing Dev Databases**: Because the project is in early development, the SQLite schema is rebuilt cleanly without multi-table heuristic data merging from legacy `apps` or `uptime_projects` tables.
- **Per-Domain Feature Toggles on Projects**: Every active **Project** participates in all three domains without enable/disable flags per domain.
- **Merging Domain Views into a Single Mega-Page**: Each sidebar section (**Backups**, **Uptime**, **Tasks & Projects**) retains its own focused **Project** view rather than nesting all three domains into a single multi-level tabbed page.
- **Unifying `Task Label`s or `Backup Key` `Label`s with `Tag`s**: Color-coded **Task Label**s and per-key **Backup Key** **Label**s remain separate from freeform **Tag**s.

## Further Notes

- Follow Better-SQLite3's synchronous transaction rule (`db.transaction()` must never wrap `async` functions): when archiving a **Project**, perform all database updates (`projects.archived_at`, rejecting active `backup_jobs`, clearing `uptime_check_queue`) inside a single synchronous transaction; when permanently deleting a **Project**, remove the **Logo** file from disk outside the SQLite transaction.
- Also update `CLIENT.md` to reflect the **Project** and **Backup Key** terminology and endpoints.

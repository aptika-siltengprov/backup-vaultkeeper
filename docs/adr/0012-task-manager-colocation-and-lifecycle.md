# Task Manager Colocation, Domain Independence, and Lifecycle Model

> **Note**: The domain-independence decision separating `projects` from Backup `apps` and `emoji` from `Logo` is superseded by [ADR-0014](./0014-unified-project-entity-across-domains.md), which unifies `Project` and its reversible `Archive` + `Permanent Delete` lifecycle across Tasks, Backup, and Uptime.

The personal Task & Project Manager lives inside `meeatwork-backend` and `meeatwork-frontend` sharing the existing SQLite database and Better Auth session boundary (`requireAuth`), while keeping `Project` decoupled from monitored backup `App` records and using reversible `Archive` (`archived_at`) plus physical `Permanent Delete` instead of Backup Monitoring's irreversible `Soft-delete` (`deleted_at`).

## Considered Options

- **Separate backend service (`apps/task-backend`) vs single backend (`apps/backend`)**:
  - *Separate backend (rejected)*: Would require either concurrent multi-process access to the Better Auth SQLite database or internal HTTP session introspection on every request, plus duplicate Docker/Nginx gateway routing for synchronous CRUD workloads.
  - *Single backend (chosen)*: Shares `db.ts`, `requireAuth`, and `/api` routing with zero extra infrastructure while isolating task management in dedicated route and service modules.
- **Foreign-key coupling to `apps` vs independent `projects` table**:
  - *Link `projects` to `apps` (rejected)*: Apps being planned do not yet have a deployed backup webhook URL (`apps.url` is `NOT NULL`), and third-party monitored Apps (e.g. Nextcloud) do not have development tasks.
  - *Independent `projects` table (chosen)*: Projects and Apps have independent lifecycles and separate label/tag tables (`task_labels` with colors vs `tags` on Apps).
- **Irreversible `Soft-delete` vs reversible `Archive` + physical `Permanent Delete`**:
  - *Reuse Backup Monitoring's `Soft-delete` (rejected)*: Backup Monitoring forbids hard deletion and hides soft-deleted Apps permanently to preserve historical audit trails (`backup_jobs`). Task management requires archiving Done tasks routinely, browsing/restoring archived items, and permanently deleting mistakes.
  - *Reversible `Archive` + physical `Permanent Delete` (chosen)*: `archived_at` hides Projects and Tasks from active views without mutating `tasks.status`, while `Permanent Delete` executes a physical `DELETE` (`ON DELETE CASCADE` for child records, `ON DELETE SET NULL` for deleted milestones) without decrementing `projects.task_seq` so `KEY-number` Task IDs are never reused.

## Consequences

- `GLOSSARY.md` remains a single root glossary divided into **Backup Monitoring** and **Task & Project Management** sections.
- `projects.task_seq` monotonically increments per project to guarantee `KEY-number` uniqueness across task deletions, while permanently deleting a Project frees its `Project Key`.
- `express.json` payload limit on `/api` is raised from `10kb` to `256kb` to accommodate Project overview and Task description Markdown documents.

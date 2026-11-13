# MeeAtWork Modular Architecture Refactoring Plan

**Status:** Proposed (Plan Only — No Application Code Edited)  
**Target Architecture:** Vertical Domain Modules (`apps/backend/src/modules/<domain>/`, `apps/frontend/src/features/<domain>/`) + Cross-Cutting `platform/`  
**References:** `AGENTS.md`, `apps/backend/AGENTS.md`, `apps/frontend/AGENTS.md`, `GLOSSARY.md`, `.agents/skills/modular-architecture/`, `.agents/skills/codebase-design/`, ADRs `0001`, `0003`, `0011`, `0012`, `0013`

---

## 1. Audit of Current Hotspots & Dependencies

### 1.1 Current Architecture State & Legacy Inventory

The codebase has completed initial structural scaffolding for domain modules in `apps/backend/src/modules/{backup,tasks,uptime}/` and `apps/frontend/src/features/{backup,tasks,uptime,auth}/`. However, substantial legacy sprawl, route-local duplicate components, monolithic test files (up to 1,360 LOC), and 137 legacy flat frontend services remain active.

#### Backend (`apps/backend/src/`)

| Domain | Active Module Location | Legacy Files Remaining | Key Seam / Responsibilities |
| --- | --- | --- | --- |
| **`backup`** | `modules/backup/`<br>- `apps/` (store, domain, routes, schemas, logo, trigger)<br>- `app-keys/` (store, routes, schemas, auth guard)<br>- `storage-targets/` (store, domain, routes, schemas)<br>- `storage-drivers/` (s3, sftp, local, test-fixtures)<br>- `jobs/` (store, trigger, domain, routes, download, verification)<br>- `dashboard/` (store, routes, schemas) | `routes/storage-targets-routes.test.ts` (1,360 LOC)<br>`routes/backup-jobs-routes.test.ts` (745 LOC)<br>`routes/apps-routes.test.ts` (727 LOC)<br>`routes/app-keys-routes.test.ts` (397 LOC)<br>`routes/dashboard-routes.test.ts` (282 LOC)<br>`seed/backup-seed.ts` (715 LOC) | Apps, App Keys, Storage Targets, Backup Jobs, Verifications, Downloads, S3/SFTP/Local drivers. Core implementations migrated; route tests and seed remain stranded in legacy directories. |
| **`tasks`** | `modules/tasks/`<br>- `projects/` (store, routes, schemas)<br>- `milestones/` (store, routes, schemas)<br>- `task-labels/` (store, routes, schemas)<br>- `tasks/` (store, domain, routes, schemas, subtasks, reorder, archived)<br>- `my-focus/` (store, domain, routes, schemas)<br>- `seed/tasks-seed.ts` (511 LOC) | `routes/tasks-routes.test.ts` (730 LOC)<br>`routes/milestones-routes.test.ts` (361 LOC)<br>`routes/projects-routes.test.ts` (306 LOC)<br>`routes/my-focus-routes.test.ts` (277 LOC)<br>`routes/task-labels-routes.test.ts` (190 LOC)<br>`seed/tasks-seed.ts` (1-line stub) | Projects, Milestones, Task Labels, Tasks, Subtasks, Reorder, My Focus, Archived. Core logic migrated; test suites still stranded in `routes/`. `tasks.store.ts` is 431 LOC. |
| **`uptime`** | `modules/uptime/`<br>- `projects/`, `monitors/`, `incidents/`, `metrics/`<br>- `worker/`, `uptime-probes/`, `seed/uptime-seed.ts` (548 LOC)<br>- Colocated route & worker test suites | `seed/uptime-seed.ts` (1-line stub) | Uptime Projects, Services, Monitors, Assertions, Check Queue, Incidents, Hourly Metrics, Retention, Probes. Backend uptime is fully migrated and colocated. |
| **`platform`** | `platform/`<br>- `auth/` (`auth-service.ts`, `auth-config-service.ts`, `auth.routes.ts`, `users.routes.ts`)<br>- `health/` (`health-service.ts`, `health.routes.ts`)<br>- `security/` (`ssrf-guard.ts`)<br>- Root: `db.ts`, `db-init-service.ts`, `app.ts`, `server.ts`, `scheduler.ts`, `uptime-worker.ts` | `routes/auth-routes*.test.ts` (3 files, 249 LOC)<br>`routes/users-routes.test.ts` (62 LOC)<br>`seed/prod-seed.ts` (64 LOC), `seed/users-seed.ts` (42 LOC) | Better Auth lifecycle, SQLite connection, SSRF guard, Health check, CLI scripts. `requireAppKey` already decoupled from `auth-service.ts` into `modules/backup/app-keys/`. |

#### Frontend (`apps/frontend/src/`)

| Domain | Active Feature Location | Legacy Remnants to Clean / Split | Key Responsibilities |
| --- | --- | --- | --- |
| **`backup`** | `features/backup/`<br>- `api/` (`apps-api.ts`, `app-keys-api.ts`, `storage-targets-api.ts`, `backup-jobs-api.ts`, `backup-dashboard-api.ts`)<br>- `types/` (`app.ts`, `app-key.ts`, `storage-target.ts`, `backup-job.ts`, `backup-dashboard.ts`)<br>- `schemas/` (`app-form-schema.ts`, `storage-target-form-schema.ts`)<br>- `components/` (`apps/`, `app-keys/`, `storage-targets/`, `dashboard/`) | `services/` (15 legacy single-function files & tests)<br>`routes/_auth/apps/-components/` (duplicate legacy modals/dialogs)<br>`routes/_auth/storage-targets/-components/` (duplicate legacy modals)<br>`routes/_auth/app-keys/-components/` (duplicate columns)<br>`routes/_auth/storage-targets/-index.test.tsx` (1,321 LOC)<br>`routes/_auth/apps/-index.test.tsx` (1,147 LOC)<br>`routes/_auth/apps/-$appId.test.tsx` (791 LOC)<br>`services/storage-targets-api.test.ts` (641 LOC)<br>`types/index.ts` lines 25–487 | Apps management, App Keys, Storage Targets, Backup Triggering, Verifications, Download, Backup Dashboard. |
| **`tasks`** | `features/tasks/`<br>- `api/` (`projects-api.ts`, `milestones-api.ts`, `task-labels-api.ts`, `tasks-api.ts`, `my-focus-api.ts`)<br>- `types/` (`project.ts`, `milestone.ts`, `task-label.ts`, `task.ts`, `my-focus.ts`)<br>- `schemas/` (`project-form-schema.ts`, `milestone-form-schema.ts`)<br>- `components/` (`projects/`, `board/`, `table/`, `milestones/`, `task-detail/`, `my-focus/`, `archived/`) | `services/` (24 legacy single-function files & tests)<br>`types/index.ts` lines 488–681<br>`routes/_auth/projects/-$projectId.task-detail.test.tsx` (784 LOC)<br>`routes/_auth/projects/-$projectId.board.test.tsx` (485 LOC)<br>`routes/_auth/projects/-$projectId.test.tsx` (453 LOC)<br>`routes/_auth/projects/-$projectId.table.test.tsx` (453 LOC)<br>`features/tasks/components/tasks/task-properties.tsx` (357 LOC)<br>`features/tasks/components/milestones/project-milestones.tsx` (303 LOC)<br>`features/tasks/components/tasks/task-labels-picker.tsx` (299 LOC) | Workspace Projects, Board, Table, Task Detail, Subtasks, Milestones, Labels, My Focus, Archived. |
| **`uptime`** | `features/uptime/`<br>- `api/` (`uptime-overview-api.ts`, `uptime-projects-api.ts`, `uptime-monitors-api.ts`, `uptime-incidents-api.ts`)<br>- `types/` (`overview.ts`, `project.ts`, `monitor.ts`, `incident.ts`)<br>- `schemas/` (`monitor-form-adapter.ts`)<br>- `components/` (`overview/`, `projects/`, `monitors/`, `incidents/`, `shared/`) | `services/` (22 legacy 1-line re-export files)<br>`types/uptime.ts` (1-line re-export stub)<br>`features/uptime/components/monitors/monitor-modal.tsx` (470 LOC)<br>`features/uptime/components/projects/project-modal.tsx` (266 LOC)<br>`features/uptime/components/incidents/create-incident-modal.tsx` (253 LOC)<br>`routes/_auth/uptime/monitors/-$monitorId.test.tsx` (365 LOC)<br>`routes/_auth/uptime/monitors/-bulk.test.tsx` (342 LOC) | Uptime Overview, Fleet Summary, Projects & Services Hierarchy, Monitors Explorer, Synthetic Probes (HTTP/TCP/DNS/SSL), Assertion Builder, Incidents & Rollup Metrics. |
| **`platform`** | `components/ui/` (shadcn primitives)<br>`components/shared/` (domain-agnostic: DataTable, ConfirmDialog, FieldWrapper, etc.)<br>`features/auth/` (`users-view.tsx`, `users-columns.tsx`, `login-form.tsx`)<br>`lib/` (`http-client.ts`, `service-error.ts`, `auth-client.ts`, `date.ts`, `formatters.ts`)<br>`hooks/` (`use-breadcrumbs.ts`, `use-mobile.ts`, `use-page-header.ts`) | `routes/_auth/users/-components/columns.tsx` (duplicate)<br>`services/http-client.ts`, `services/service-error.ts`, `services/types.ts`<br>`types/index.ts` lines 1–24 (`SidebarNavItem`, `UserResponse`)<br>Route tests: `-design-system.test.tsx`, `-my-focus.test.tsx`, `-index.test.tsx` still mocking legacy `@/services/*` | App shell, navigation sidebar, theme, authentication guards, user management table, shared design-system UI primitives. |

---

### 1.2 Oversized Files & Test Suite Hotspots

#### Production Files (> 200 UI or > 250–300 Backend/Schema)

| Layer | File | LOC | Target Ceiling | Review Trigger | Action & Seam Analysis |
| --- | --- | --- | --- | --- | --- |
| Backend | `seed/backup-seed.ts` | 715 | — | Domain split | Move to `modules/backup/seed/backup-seed.ts`. Cohesive mock fixtures. |
| Backend | `modules/tasks/tasks/tasks.store.ts` | 431 | 250 | > 250 | Split: extract `archived-tasks.store.ts` (already begun at 54 LOC) and `task-reorder.store.ts` (already begun at 55 LOC) to bring `tasks.store.ts` to ~220 LOC. |
| Backend | `modules/backup/jobs/backup-jobs.store.ts` | 342 | 250 | > 250 | Extract verification job queries and status transition helper to stay ~220 LOC. |
| Backend | `modules/backup/storage-targets/storage-targets.store.ts` | 334 | 250 | > 250 | Extract target connection test orchestration into `storage-targets.connection.ts`. |
| Backend | `modules/backup/apps/apps.store.ts` | 315 | 250 | > 250 | Extract app tag queries into `app-tags.store.ts`. |
| Backend | `modules/uptime/worker/uptime-assertions.ts` | 298 | 250 | > 250 | **Intentional LOC Exception**: Pure functional evaluator with 5 assertion types (`statusCode`, `bodyContains`, `bodyRegex`, `header`, `jsonPath`). Zero I/O, shallow nesting. Keep cohesive. |
| Backend | `modules/uptime/uptime-probes/http-probe.ts` | 293 | 250 | > 250 | **Intentional LOC Exception**: Cohesive single adapter handling SSRF guard, redirect limits, custom auth headers, timing, and assertion dispatch. |
| Backend | `modules/backup/storage-drivers/sftp-driver.ts` | 264 | 250 | > 250 | **Intentional LOC Exception**: Cohesive single adapter managing `ssh2` SFTP stream and host connection. |
| Frontend | `types/index.ts` | 681 | 300 | > 300 | Monolithic legacy file duplicating domain types. Delete or deprecate to thin re-export of domain types. |
| Frontend | `features/uptime/components/monitors/monitor-modal.tsx` | 470 | 150 | > 200 | Split: extract form submission and tab state into `hooks/use-monitor-form.ts` (~90 LOC); shell drops to <= 150 LOC. |
| Frontend | `features/backup/components/apps/app-modal.tsx` | 465 | 150 | > 200 | Split: extract logo upload & schedule state into `hooks/use-app-modal-form.ts` (~90 LOC) and field sections into `app-modal-fields.tsx` (~120 LOC); shell drops to <= 140 LOC. |
| Frontend | `features/backup/components/storage-targets/storage-target-modal.tsx` | 413 | 150 | > 200 | Split: extract form orchestration into `hooks/use-storage-target-form.ts` (~100 LOC); modal shell drops to <= 150 LOC. |
| Frontend | `features/tasks/components/tasks/task-properties.tsx` | 357 | 150 | > 200 | Split: extract priority/type picker and milestone selector into `task-property-pickers.tsx` (~110 LOC). |
| Frontend | `features/tasks/components/milestones/project-milestones.tsx` | 303 | 150 | > 200 | Split: extract milestone form dialog into `milestone-form-dialog.tsx` (~130 LOC). |
| Frontend | `features/tasks/components/tasks/task-labels-picker.tsx` | 299 | 150 | > 200 | Split: extract inline label creation popover into `task-label-create-popover.tsx` (~90 LOC). |
| Frontend | `features/tasks/components/board/project-board.tsx` | 275 | 150 | > 200 | Split: extract drag-and-drop sensors and reorder callback into `hooks/use-project-board.ts` (~110 LOC). |
| Frontend | `features/uptime/components/monitors/uptime-monitor-detail-page.tsx` | 267 | 150 | > 200 | Split: extract monitor action header and tab panels. |
| Frontend | `features/uptime/components/projects/project-modal.tsx` | 266 | 150 | > 200 | Split: extract project form adapter and field section (~90 LOC). |
| Frontend | `features/tasks/components/table/project-table.tsx` | 259 | 150 | > 200 | Split: extract table toolbar and filter state into `project-table-toolbar.tsx` (~90 LOC). |
| Frontend | `features/uptime/components/incidents/create-incident-modal.tsx` | 253 | 150 | > 200 | Split: extract incident form adapter and inputs (~80 LOC). |
| Frontend | `features/tasks/components/tasks/task-detail-view.tsx` | 249 | 150 | > 200 | Split: presentational shell composing markdown editor, properties, subtasks. |
| Frontend | `features/uptime/components/projects/service-modal.tsx` | 227 | 150 | > 200 | Split: extract service form adapter. |
| Frontend | `features/tasks/components/table/project-table-columns.tsx` | 241 | 150 | > 200 | **Intentional LOC Exception**: Declarative TanStack Table `ColumnDef<TaskRecord>[]` definitions. Low cyclomatic complexity, zero branching. |
| Frontend | `features/uptime/components/monitors/columns.tsx` | 221 | 150 | > 200 | **Intentional LOC Exception**: Declarative TanStack Table `ColumnDef<UptimeMonitor>[]` definitions. |

#### Monolithic Test Suites (> 400 LOC)

| Layer | Test File | Current LOC | Ceiling | Target Decomposition Strategy |
| --- | --- | --- | --- | --- |
| Backend | `routes/storage-targets-routes.test.ts` | 1,360 | 350 | Move to `modules/backup/storage-targets/` and split by scenario:<br>1. `storage-targets-crud.routes.test.ts` (~320 LOC)<br>2. `storage-targets-secrets.routes.test.ts` (~290 LOC)<br>3. `storage-targets-connection.routes.test.ts` (~310 LOC)<br>4. `storage-targets-auth.routes.test.ts` (~280 LOC) |
| Backend | `routes/backup-jobs-routes.test.ts` | 745 | 350 | Move to `modules/backup/jobs/` and split by scenario:<br>1. `backup-jobs-trigger.routes.test.ts` (~320 LOC)<br>2. `backup-jobs-lifecycle.routes.test.ts` (~260 LOC)<br>3. `backup-jobs-verification.routes.test.ts` (~220 LOC) |
| Backend | `routes/tasks-routes.test.ts` | 730 | 350 | Move to `modules/tasks/tasks/` and split by scenario:<br>1. `tasks-crud.routes.test.ts` (~280 LOC)<br>2. `tasks-reorder-archive.routes.test.ts` (~250 LOC)<br>3. `subtasks.routes.test.ts` (~220 LOC) |
| Backend | `routes/apps-routes.test.ts` | 727 | 350 | Move to `modules/backup/apps/` and split by scenario:<br>1. `apps-crud.routes.test.ts` (~320 LOC)<br>2. `apps-tokens-logos.routes.test.ts` (~280 LOC) |
| Backend | `routes/app-keys-routes.test.ts` | 397 | 350 | Move to `modules/backup/app-keys/app-keys.routes.test.ts` (near ceiling; extract global keys test if needed). |
| Backend | `routes/milestones-routes.test.ts` | 361 | 350 | Move to `modules/tasks/milestones/milestones.routes.test.ts`. |
| Frontend | `routes/_auth/storage-targets/-index.test.tsx` | 1,321 | 350 | Split by user scenario:<br>1. `storage-targets-list.test.tsx` (~320 LOC)<br>2. `storage-targets-modal.test.tsx` (~340 LOC)<br>3. `storage-targets-connection.test.tsx` (~310 LOC)<br>4. `storage-targets-delete.test.tsx` (~260 LOC) |
| Frontend | `routes/_auth/apps/-index.test.tsx` | 1,147 | 350 | Split by user scenario:<br>1. `apps-list.test.tsx` (~320 LOC)<br>2. `apps-create-edit-modal.test.tsx` (~350 LOC)<br>3. `apps-delete-actions.test.tsx` (~280 LOC) |
| Frontend | `routes/_auth/apps/-$appId.test.tsx` | 791 | 350 | Split by tab:<br>1. `app-detail-overview.test.tsx` (~280 LOC)<br>2. `app-detail-keys.test.tsx` (~260 LOC)<br>3. `app-detail-jobs.test.tsx` (~270 LOC) |
| Frontend | `routes/_auth/projects/-$projectId.task-detail.test.tsx` | 784 | 350 | Split into `task-detail-sheet.test.tsx` (~340 LOC) and `task-detail-page.test.tsx` (~340 LOC). |
| Frontend | `services/storage-targets-api.test.ts` | 641 | 350 | Move to `features/backup/api/storage-targets-api.test.ts` and split into `storage-targets-crud.test.ts` (~310 LOC) and `storage-targets-connection.test.ts` (~260 LOC). |
| Frontend | `routes/_auth/projects/-$projectId.board.test.tsx` | 485 | 350 | Split into board rendering vs drag-and-drop / reordering tests. |
| Frontend | `routes/_auth/projects/-$projectId.table.test.tsx` | 453 | 350 | Split into table rendering vs sorting / filter tests. |
| Frontend | `routes/_auth/projects/-$projectId.test.tsx` | 453 | 350 | Split into project overview vs tab navigation tests. |

---

### 1.3 Cross-Domain & Circular Dependency Status

1. **Circular Dependency Resolved**:
   - `apps.store.ts` owns `getDecryptedTriggerToken` (pure DB read + decrypt, zero dependency on `backup-jobs`).
   - `backup-jobs.store.ts` owns `rejectActiveForApp` (pure DB update, zero dependency on `apps`).
   - `backup-jobs.trigger.ts` orchestrates triggers by reading from `apps.store` and dispatching via `trigger-sender.ts`. Acyclic DAG preserved.
2. **Platform-to-Domain Inversion Cleaned**:
   - `requireAppKey` middleware lives in `modules/backup/app-keys/require-app-key.ts` and is re-exported from `modules/backup/index.ts`.
   - `platform/auth/auth-service.ts` is 100% decoupled from `backup`.
3. **Frontend Legacy Service Dependency Elimination**:
   - 137 legacy service files in `apps/frontend/src/services/` still exist because route tests mock `@/services/*`.
   - Re-target all route tests to feature APIs (`@/features/backup/api`, `@/features/tasks/api`, `@/features/uptime/api`) so `services/` can be deleted with zero regressions.

---

## 2. Phased Execution Strategy & Parallel Shards

```
Phase 0 (Sequential)  ──►  Shared Platform Primitives, Test Helpers & Barrel Stubs
                              │
        ┌─────────────────────┼─────────────────────┬─────────────────────┐
        ▼                     ▼                     ▼                     ▼
  Shard A: backup       Shard B: tasks        Shard C: uptime       Shard D: platform
  (Phase 1 Parallel)    (Phase 1 Parallel)    (Phase 1 Parallel)    (Phase 1 Parallel)
        │                     │                     │                     │
        └─────────────────────┼─────────────────────┴─────────────────────┘
                              ▼
Phase 2 (Sequential)  ──►  Rewire Route Tests, Delete Legacy Files & Final Gate Verification
```

### Strict Non-Collision Rules for Phase 1
1. **Isolated Write Directories**: Each shard has exclusive write permission over its own `modules/<domain>/` and `features/<domain>/` directories.
2. **Zero Cross-Shard Edits**: No shard may touch another domain's files or shared files (`routes/index.ts`, `app-sidebar.tsx`, `types/index.ts`, `db-init-service.ts`, `db.ts`).
3. **Route Test Ownership**: Each shard owns only its corresponding route test files in `apps/backend/src/routes/<domain>-*.test.ts` and `apps/frontend/src/routes/_auth/<domain>/**`.
4. **Behavior Preservation**: Every commit must be a pure refactor (`refactor(<scope>): ...`). No behavior changes or API alterations.

---

## 3. Phase 0 — Shared Contracts & Platform Prep (Sequential)

**Goal:** Establish shared contracts, ensure shared infrastructure is cleanly placed, and verify baseline gates before parallel subagents start.

### Deliverables
1. **Platform HTTP & Result Contracts**:
   - Verify `apps/frontend/src/lib/http-client.ts`, `apps/frontend/src/lib/service-error.ts`, and `apps/frontend/src/lib/api-types.ts` (`ActionResult`, `VoidResult`, `MutationResult`) provide all shared client utilities.
2. **Platform Shared Types**:
   - Ensure `apps/frontend/src/types/platform.ts` exports `SidebarNavItem` and `UserResponse`.
3. **Seed Scaffolding**:
   - Verify `apps/backend/src/seed/types.ts` provides all shared seed options and timestamp utility signatures.
4. **Verification Gate**:
   - Run `make check` and confirm baseline test suites pass before launching Phase 1.

---

## 4. Phase 1 — Parallel Domain Shards

### Shard A: `backup` Domain

#### 1. Exact Files Owned & Exclusions
- **Backend Files Owned (`apps/backend/`)**:
  - `src/modules/backup/**` (all files: `index.ts`, `apps/`, `app-keys/`, `storage-targets/`, `storage-drivers/`, `jobs/`, `dashboard/`)
  - Target: `src/modules/backup/seed/backup-seed.ts` (moved from `src/seed/backup-seed.ts`)
  - Target: Move & split test suites from `src/routes/`:
    - `src/routes/storage-targets-routes.test.ts` → `src/modules/backup/storage-targets/storage-targets-*.routes.test.ts`
    - `src/routes/backup-jobs-routes.test.ts` → `src/modules/backup/jobs/backup-jobs-*.routes.test.ts`
    - `src/routes/apps-routes.test.ts` → `src/modules/backup/apps/apps-*.routes.test.ts`
    - `src/routes/app-keys-routes.test.ts` → `src/modules/backup/app-keys/app-keys.routes.test.ts`
    - `src/routes/dashboard-routes.test.ts` → `src/modules/backup/dashboard/backup-dashboard.routes.test.ts`
- **Frontend Files Owned (`apps/frontend/`)**:
  - `src/features/backup/**` (all files: `index.ts`, `api/`, `types/`, `schemas/`, `hooks/`, `components/`)
  - `src/routes/_auth/apps/**` (route adapters and tests)
  - `src/routes/_auth/app-keys/**` (route adapters and tests)
  - `src/routes/_auth/storage-targets/**` (route adapters and tests)
  - `src/routes/_auth/index.tsx` & `src/routes/_auth/-index.test.tsx` (Backup Dashboard)
- **Strict Exclusions**:
  - Must NOT edit `modules/tasks/`, `modules/uptime/`, `platform/`, `features/tasks/`, `features/uptime/`, `features/auth/`, `routes/index.ts`, `app-sidebar.tsx`, `types/index.ts`, `db.ts`, or `db-init-service.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Backend Store Decompositions**:
  - `apps.store.ts` (315 LOC) → extract `app-tags.store.ts` (~60 LOC) to bring `apps.store.ts` to ~220 LOC.
  - `storage-targets.store.ts` (334 LOC) → extract `storage-targets.connection.ts` (~90 LOC) for driver test orchestration; store remains ~230 LOC.
  - `backup-jobs.store.ts` (342 LOC) → extract verification query helpers into `backup-jobs.queries.ts` (~80 LOC); store remains ~240 LOC.
  - Move `seed/backup-seed.ts` (715 LOC) to `modules/backup/seed/backup-seed.ts`. Add a 1-line re-export stub in `src/seed/backup-seed.ts` for Phase 0/1 compatibility.
- **Frontend Component Decompositions**:
  - `app-modal.tsx` (465 LOC) → extract `hooks/use-app-modal-form.ts` (~90 LOC) and `components/apps/app-modal-fields.tsx` (~130 LOC); shell drops to <= 140 LOC.
  - `storage-target-modal.tsx` (413 LOC) → extract `hooks/use-storage-target-form.ts` (~100 LOC); shell drops to <= 140 LOC.
  - Delete duplicate files in `routes/_auth/apps/-components/`, `routes/_auth/storage-targets/-components/`, and `routes/_auth/app-keys/-components/`. All routes import directly from `@/features/backup`.
- **Intentional LOC Exceptions**:
  - `storage-drivers/sftp-driver.ts` (264 LOC): Single cohesive adapter managing `ssh2` stream and connection lifecycle. Splitting would leak session state.
- **Test Suite Splits**:
  - `storage-targets-routes.test.ts` (1,360 LOC) → split into `storage-targets-crud.routes.test.ts`, `storage-targets-secrets.routes.test.ts`, `storage-targets-connection.routes.test.ts`, `storage-targets-auth.routes.test.ts`.
  - `backup-jobs-routes.test.ts` (745 LOC) → split into `backup-jobs-trigger.routes.test.ts`, `backup-jobs-lifecycle.routes.test.ts`, `backup-jobs-verification.routes.test.ts`.
  - `apps-routes.test.ts` (727 LOC) → split into `apps-crud.routes.test.ts` and `apps-tokens-logos.routes.test.ts`.
  - Frontend `storage-targets/-index.test.tsx` (1,321 LOC) → split into `storage-targets-list.test.tsx`, `storage-targets-modal.test.tsx`, `storage-targets-connection.test.tsx`, `storage-targets-delete.test.tsx`.
  - Frontend `apps/-index.test.tsx` (1,147 LOC) → split into `apps-list.test.tsx`, `apps-create-edit-modal.test.tsx`, `apps-delete-actions.test.tsx`.
  - Frontend `apps/-$appId.test.tsx` (791 LOC) → split into `app-detail-overview.test.tsx`, `app-detail-keys.test.tsx`, `app-detail-jobs.test.tsx`.
  - Frontend `storage-targets-api.test.ts` (641 LOC) → move to `features/backup/api/` and split into `storage-targets-crud.test.ts` and `storage-targets-connection.test.ts`.

#### 3. Commit Sequence
1. `refactor(backup): decompose backend storage-targets, apps, and backup-jobs stores`
2. `refactor(backup): move backup-seed and colocate backend backup route tests`
3. `refactor(backup): decompose frontend app-modal and storage-target-modal into hooks and fields`
4. `refactor(backup): eliminate route-local -components and split frontend backup test suites`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/modules/backup/`
- `pnpm --filter meeatwork-frontend exec vitest run src/features/backup/ src/routes/_auth/apps/ src/routes/_auth/app-keys/ src/routes/_auth/storage-targets/ src/routes/_auth/-index.test.tsx`
- `make check`

---

### Shard B: `tasks` Domain

#### 1. Exact Files Owned & Exclusions
- **Backend Files Owned (`apps/backend/`)**:
  - `src/modules/tasks/**` (all files: `index.ts`, `projects/`, `milestones/`, `task-labels/`, `tasks/`, `my-focus/`, `seed/`)
  - Target: Move & split test suites from `src/routes/`:
    - `src/routes/tasks-routes.test.ts` → `src/modules/tasks/tasks/tasks-*.routes.test.ts`
    - `src/routes/milestones-routes.test.ts` → `src/modules/tasks/milestones/milestones.routes.test.ts`
    - `src/routes/projects-routes.test.ts` → `src/modules/tasks/projects/projects.routes.test.ts`
    - `src/routes/my-focus-routes.test.ts` → `src/modules/tasks/my-focus/my-focus.routes.test.ts`
    - `src/routes/task-labels-routes.test.ts` → `src/modules/tasks/task-labels/task-labels.routes.test.ts`
- **Frontend Files Owned (`apps/frontend/`)**:
  - `src/features/tasks/**` (all files: `index.ts`, `api/`, `types/`, `schemas/`, `components/`)
  - `src/routes/_auth/projects/**` (route adapters and tests)
  - `src/routes/_auth/my-focus.tsx` & `src/routes/_auth/-my-focus.test.tsx`
  - `src/routes/_auth/archived.tsx` & `src/routes/_auth/-archived.test.tsx`
- **Strict Exclusions**:
  - Must NOT edit `modules/backup/`, `modules/uptime/`, `platform/`, `features/backup/`, `features/uptime/`, `features/auth/`, `routes/index.ts`, `app-sidebar.tsx`, `types/index.ts`, `db.ts`, or `db-init-service.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Backend Store Decompositions**:
  - `tasks.store.ts` (431 LOC) → extract `task-reorder.store.ts` (~80 LOC) and `archived-tasks.store.ts` (~90 LOC); core `tasks.store.ts` drops to ~240 LOC.
- **Frontend Component Decompositions**:
  - `task-properties.tsx` (357 LOC) → extract priority/type selector and milestone selector into `task-property-pickers.tsx` (~110 LOC); shell drops to <= 150 LOC.
  - `project-milestones.tsx` (303 LOC) → extract milestone form dialog into `milestone-form-dialog.tsx` (~130 LOC); list drops to <= 150 LOC.
  - `task-labels-picker.tsx` (299 LOC) → extract inline label creation into `task-label-create-popover.tsx` (~90 LOC); picker drops to <= 150 LOC.
  - `project-board.tsx` (275 LOC) → extract drag-and-drop sensor handling into `hooks/use-project-board.ts` (~110 LOC); shell drops to <= 150 LOC.
  - `project-table.tsx` (259 LOC) → extract table toolbar and filter state into `project-table-toolbar.tsx` (~90 LOC); shell drops to <= 150 LOC.
  - `task-detail-view.tsx` (249 LOC) → presentational shell composing markdown editor, properties, and subtasks.
- **Intentional LOC Exceptions**:
  - `project-table-columns.tsx` (241 LOC): Declarative TanStack Table column definitions (`ColumnDef<TaskRecord>[]`). Low complexity, zero branching.
- **Test Suite Splits**:
  - `tasks-routes.test.ts` (730 LOC) → split into `tasks-crud.routes.test.ts`, `tasks-reorder-archive.routes.test.ts`, and `subtasks.routes.test.ts`.
  - Frontend `-$projectId.task-detail.test.tsx` (784 LOC) → split into `task-detail-sheet.test.tsx` (~340 LOC) and `task-detail-page.test.tsx` (~340 LOC).
  - Frontend `-$projectId.board.test.tsx` (485 LOC) → split into board columns rendering vs DnD reordering tests.
  - Frontend `-$projectId.table.test.tsx` (453 LOC) → split into table rendering vs sorting/filter tests.
  - Frontend `-$projectId.test.tsx` (453 LOC) → split into overview tab vs navigation tests.

#### 3. Commit Sequence
1. `refactor(tasks): split tasks.store.ts into core, reorder, and archive stores`
2. `refactor(tasks): colocate and split backend tasks route test suites`
3. `refactor(tasks): decompose task-properties, milestones, board, and table components`
4. `refactor(tasks): split frontend project and task-detail test suites`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/modules/tasks/`
- `pnpm --filter meeatwork-frontend exec vitest run src/features/tasks/ src/routes/_auth/projects/ src/routes/_auth/-my-focus.test.tsx src/routes/_auth/-archived.test.tsx`
- `make check`

---

### Shard C: `uptime` Domain

#### 1. Exact Files Owned & Exclusions
- **Backend Files Owned (`apps/backend/`)**:
  - `src/modules/uptime/**` (all files: `index.ts`, `schemas/`, `projects/`, `monitors/`, `incidents/`, `metrics/`, `worker/`, `uptime-probes/`, `seed/`, tests)
- **Frontend Files Owned (`apps/frontend/`)**:
  - `src/features/uptime/**` (all files: `index.ts`, `api/`, `types/`, `schemas/`, `components/`, tests)
  - `src/routes/_auth/uptime/**` (route adapters and tests)
- **Strict Exclusions**:
  - Must NOT edit `modules/backup/`, `modules/tasks/`, `platform/`, `features/backup/`, `features/tasks/`, `features/auth/`, `routes/index.ts`, `scheduler.ts`, `uptime-worker.ts`, `app-sidebar.tsx`, `types/index.ts`, `db.ts`, or `db-init-service.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Backend Module Depth & Invariants**:
  - Backend uptime is already well-factored and split across domain, store, and routes.
  - Document intentional LOC exceptions for `uptime-assertions.ts` (298 LOC) and `http-probe.ts` (293 LOC) per rubric criteria (pure evaluator and cohesive adapter).
- **Frontend Component Decompositions**:
  - `monitor-modal.tsx` (470 LOC) → extract form state and probe tab handling into `hooks/use-monitor-form.ts` (~90 LOC); modal shell drops to <= 150 LOC.
  - `project-modal.tsx` (266 LOC) → extract form schema/adapter into `project-modal-form.ts` (~80 LOC).
  - `create-incident-modal.tsx` (253 LOC) → extract form adapter into `incident-modal-form.ts` (~70 LOC).
  - `service-modal.tsx` (227 LOC) → extract service form adapter into `service-modal-form.ts` (~60 LOC).
  - `uptime-monitor-detail-page.tsx` (267 LOC) → extract monitor header and action menu into `monitor-detail-header.tsx` (~80 LOC).
- **Intentional LOC Exceptions**:
  - `features/uptime/components/monitors/columns.tsx` (221 LOC): Declarative TanStack Table column definitions (`ColumnDef<UptimeMonitor>[]`).
- **Test Suite Review**:
  - Backend uptime route tests are already cleanly split into `uptime-monitors-crud.routes.test.ts` (397 LOC) and `uptime-monitors-bulk-tags.routes.test.ts` (374 LOC).
  - Frontend `uptime/monitors/-$monitorId.test.tsx` (365 LOC) and `uptime/monitors/-bulk.test.tsx` (342 LOC) remain under 350 LOC.

#### 3. Commit Sequence
1. `refactor(uptime): add LOC exception annotations to backend assertions and http probe`
2. `refactor(uptime): decompose frontend monitor-modal, project-modal, and incident-modal`
3. `refactor(uptime): extract monitor-detail-header and finalize thin uptime route adapters`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/modules/uptime/`
- `pnpm --filter meeatwork-frontend exec vitest run src/features/uptime/ src/routes/_auth/uptime/`
- `make check`

---

### Shard D: `platform` & Cross-Cutting Shell

#### 1. Exact Files Owned & Exclusions
- **Backend Files Owned (`apps/backend/`)**:
  - `src/platform/**` (all files: `index.ts`, `auth/`, `health/`, `security/`)
  - Target: Move platform route tests from `src/routes/`:
    - `src/routes/auth-routes.test.ts` → `src/platform/auth/auth.routes.test.ts`
    - `src/routes/auth-routes.full.test.ts` → `src/platform/auth/auth-full.routes.test.ts`
    - `src/routes/auth-routes.security.test.ts` → `src/platform/auth/auth-security.routes.test.ts`
    - `src/routes/users-routes.test.ts` → `src/platform/auth/users.routes.test.ts`
  - `src/seed/users-seed.ts`, `src/seed/types.ts`
- **Frontend Files Owned (`apps/frontend/`)**:
  - `src/features/auth/**` (`users-view.tsx`, `users-columns.tsx`, `types.ts`, `index.ts`)
  - `src/components/layout/**` (or app shell: `app-sidebar.tsx`, `nav-main.tsx`, `nav-user.tsx`, `app-logo.tsx`, `theme-provider.tsx`)
  - `src/components/ui/**` (shadcn primitives)
  - `src/components/shared/**` (domain-agnostic UI: `data-table.tsx`, `confirm-dialog.tsx`, `field-wrapper.tsx`, `placeholder-states.tsx`, `action-menu.tsx`, etc.)
  - `src/routes/__root.tsx`, `src/routes/login.tsx`, `src/routes/_auth.tsx`, `src/routes/_auth/about.tsx`, `src/routes/_auth/users/index.tsx`, `src/routes/_auth/design-system.tsx`, `src/routes/_auth/-design-system/**`
  - Route tests: `-auth.test.tsx`, `-login.test.tsx`, `-404-and-error-boundary.test.tsx`, `-design-system.test.tsx`, `users/-index.test.tsx`
  - `src/types/platform.ts`
- **Strict Exclusions**:
  - Must NOT edit `modules/{backup,tasks,uptime}/`, `features/{backup,tasks,uptime}/`, `routes/index.ts`, `scheduler.ts`, or `uptime-worker.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Preserve ADR-0001**: `platform/auth/auth-service.ts` remains the sole importer of `better-auth`.
- **Remove Duplicate User Columns**: Delete `routes/_auth/users/-components/columns.tsx`; route imports `UsersView` and columns directly from `@/features/auth`.
- **Shared Primitives Cleanup**: Ensure domain-agnostic components in `components/shared/` contain zero backup, task, or uptime imports.

#### 3. Commit Sequence
1. `refactor(platform): colocate backend auth and users route tests in platform/auth/`
2. `refactor(platform): clean duplicate user columns and ensure shared UI is domain-agnostic`
3. `refactor(platform): re-target platform route tests from legacy services to features/auth`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/platform/`
- `pnpm --filter meeatwork-frontend exec vitest run src/components/ src/features/auth/ src/routes/_auth/users/ src/routes/-auth.test.tsx src/routes/-login.test.tsx`
- `make check`

---

## 5. Phase 2 — Integration, Cleanup & Verification (Sequential)

Once Shards A, B, C, and D pass their shard verification gates, execute Phase 2 sequentially:

### 1. Delete Emptied Legacy Directories & Monolithic Files
- **Backend**:
  - Verify all 14 test files in `apps/backend/src/routes/*.test.ts` have been migrated into their respective `modules/` or `platform/` folders. Delete `apps/backend/src/routes/*.test.ts`.
  - Remove compatibility stub `apps/backend/src/seed/backup-seed.ts` once `prod-seed.ts` imports directly from `modules/backup/seed/backup-seed.js`.
  - Clean `src/seed/tasks-seed.ts` and `src/seed/uptime-seed.ts` stubs if direct imports are used in `prod-seed.ts`.
- **Frontend**:
  - Delete all 137 files in `apps/frontend/src/services/` (all API callers now import from `@/features/<domain>/api`).
  - Delete duplicate route-local `-components/` directories:
    - `apps/frontend/src/routes/_auth/apps/-components/`
    - `apps/frontend/src/routes/_auth/storage-targets/-components/`
    - `apps/frontend/src/routes/_auth/app-keys/-components/`
    - `apps/frontend/src/routes/_auth/users/-components/`
  - Delete `apps/frontend/src/types/uptime.ts` (stub).
  - Deprecate or shrink `apps/frontend/src/types/index.ts`: re-export public types from `@/features/backup`, `@/features/tasks`, and `@/types/platform`, or delete if all callers have transitioned to domain barrels.

### 2. Verify Root Entrypoints & Routing
- Confirm `apps/backend/src/routes/index.ts` cleanly mounts domain routers.
- Confirm `apps/backend/src/scheduler.ts` and `apps/backend/src/uptime-worker.ts` import strictly from domain facades (`modules/backup/index.js`, `modules/uptime/index.js`).
- Confirm `apps/frontend/src/components/app-sidebar.tsx` imports `NewProjectDialog`, `fetchProjects`, and `Project` strictly from `@/features/tasks`.
- Confirm `routeTree.gen.ts` remains consistent and clean (`pnpm --filter meeatwork-frontend run build`).

### 3. Architecture & Seam Verification
- Verify zero circular dependencies across packages.
- Verify zero cross-domain deep imports: domains import each other only through public `index.ts` facades.
- Verify `db.ts` remains sole `better-sqlite3` importer.
- Verify `auth-service.ts` remains sole `better-auth` importer.

### 4. Final Quality Gates
```bash
make check   # tsc both apps + eslint both apps + prettier check
make test    # full vitest run across meeatwork-backend (55+ files) and meeatwork-frontend (122+ files)
make build   # full production build for backend and frontend
```

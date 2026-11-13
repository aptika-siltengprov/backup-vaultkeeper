# MeeAtWork Modular Architecture Refactoring Plan

**Status:** Proposed (Plan Only — No Application Code Edited)  
**Target Architecture:** Vertical Domain Modules (`apps/backend/src/modules/<domain>/`, `apps/frontend/src/features/<domain>/`) + Cross-Cutting `platform/`  
**References:** `AGENTS.md`, `apps/backend/AGENTS.md`, `apps/frontend/AGENTS.md`, `GLOSSARY.md`, `.agents/skills/modular-architecture/`, `.agents/skills/codebase-design/`, ADRs `0001`, `0003`, `0011`, `0012`, `0013`

---

## 1. Audit of Current Hotspots & Dependencies

### 1.1 Legacy Flat File Inventory by Domain

#### Backend (`apps/backend/src/`)

| Domain | `routes/` | `services/` | `types/` | Other |
| --- | --- | --- | --- | --- |
| **`backup`** | `apps-routes.ts` (105)<br>`app-keys-routes.ts` (63)<br>`storage-targets-routes.ts` (98)<br>`backup-jobs-routes.ts` (180)<br>`dashboard-routes.ts` (19) *(backup stats)* | `apps-service.ts` (398)<br>`app-keys-service.ts` (135)<br>`storage-targets-service.ts` (472)<br>`backup-jobs-service.ts` (498)<br>`backup-verification-service.ts` (143)<br>`backup-download-service.ts` (34)<br>`dashboard-service.ts` (85)<br>`logo-store.ts` (19)<br>`trigger-sender.ts` (66)<br>`storage-drivers/{index,types,local-driver,s3-driver,sftp-driver,test-fixtures}.ts` | `app-schemas.ts` (47)<br>`app-keys-schemas.ts` (11)<br>`storage-targets-schemas.ts` (227)<br>`backup-jobs-schemas.ts` (165)<br>`backup-file-verifications-schemas.ts` (13)<br>*(subset of `types/index.ts`)* | `scheduler.ts` (117, shared w/ uptime)<br>`scheduler-cron.ts` (35) |
| **`tasks`** | `projects-routes.ts` (131)<br>`milestones-routes.ts` (31)<br>`tasks-routes.ts` (68)<br>`subtasks-routes.ts` (31)<br>`task-labels-routes.ts` (53)<br>`my-focus-routes.ts` (35) | `projects-service.ts` (142)<br>`milestones-service.ts` (167)<br>`tasks-service.ts` (652)<br>`task-labels-service.ts` (110)<br>`my-focus-service.ts` (75) | `projects-schemas.ts` (48)<br>`milestones-schemas.ts` (40)<br>`tasks-schemas.ts` (133)<br>`task-labels-schemas.ts` (40) | `test-utils/task-manager-helpers.ts` (34) |
| **`uptime`** | `uptime-overview-routes.ts` (17)<br>`uptime-projects-routes.ts` (111)<br>`uptime-monitors-routes.ts` (152)<br>`uptime-incidents-routes.ts` (89) | `uptime-projects-service.ts` (326)<br>`uptime-monitors-service.ts` (750)<br>`uptime-incidents-service.ts` (434)<br>`uptime-metrics-service.ts` (444)<br>`uptime-overview-service.ts` (309)<br>`uptime-assertions.ts` (297)<br>`uptime-scheduler-service.ts` (122)<br>`uptime-worker-service.ts` (446)<br>`uptime-retention-service.ts` (46)<br>`uptime-probes/{index,types,http-probe,tcp-probe,dns-probe,ssl-probe}.ts` | `uptime-schemas.ts` (523) | `uptime-worker.ts` (81) |
| **`platform`** | `index.ts` (42)<br>`health-routes.ts` (14)<br>`auth-routes.ts` (14)<br>`users-routes.ts` (16) | `auth-service.ts` (196)<br>`auth-config-service.ts` (8)<br>`health-service.ts` (9)<br>`ssrf-guard.ts` (122)<br>`prod-seed-service.ts` (1906, cross-domain) | `index.ts` (120, mixed backup+platform) | `db.ts`, `db-init-service.ts` (663), `app.ts`, `server.ts`, `config/`, `middlewares/`, `utils/`, `scripts/`, `test-utils/build-app.ts` |

#### Frontend (`apps/frontend/src/`)

| Domain | `services/` | `types/` | `routes/` & `-components/` | `components/` / `lib/` / `hooks/` |
| --- | --- | --- | --- | --- |
| **`backup`** | `fetch-apps.ts`, `create-app.ts`, `update-app.ts`, `delete-app.ts`, `regenerate-trigger-token.ts`, `fetch-app-keys.ts`, `create-app-key.ts`, `revoke-app-key.ts`, `storage-targets-api.ts` (242), `list-backup-jobs.ts`, `fetch-backup-job.ts`, `trigger-backup.ts`, `cancel-backup-job.ts`, `verify-backup-file.ts`, `list-backup-verifications.ts`, `fetch-dashboard-stats.ts` | Subset of `types/index.ts` (lines 25–487: `App`, `AppKey*`, `StorageTarget*`, `BackupJob*`, `DashboardStats*`, `BackupFileVerification*`) | `_auth/index.tsx` (402, Backup Dashboard)<br>`_auth/apps.tsx`, `_auth/apps/{index,$appId}.tsx` (283)<br>`_auth/apps/-components/{app-modal,backup-columns,backup-detail-dialog,columns,create-key-dialog,regenerate-trigger-dialog,trigger-backup-dialog}.tsx`<br>`_auth/app-keys/index.tsx`, `_auth/app-keys/-components/columns.tsx`<br>`_auth/storage-targets/index.tsx`, `_auth/storage-targets/-components/{columns,local-fields,s3-fields,sftp-fields,storage-target-form-schema,storage-target-modal,sub-component-types}.tsx` | `components/shared/app-key-columns.tsx`<br>`components/shared/trigger-badge.tsx`<br>`hooks/use-revoke-key.ts` |
| **`tasks`** | `fetch-projects.ts`, `fetch-project.ts`, `create-project.ts`, `update-project.ts`, `delete-project.ts`, `fetch-tasks.ts`, `fetch-task.ts`, `create-task.ts`, `update-task.ts`, `delete-task.ts`, `reorder-tasks.ts`, `archive-done-tasks.ts`, `fetch-archived-tasks.ts`, `create-subtask.ts`, `update-subtask.ts`, `delete-subtask.ts`, `fetch-project-milestones.ts`, `create-milestone.ts`, `update-milestone.ts`, `delete-milestone.ts`, `fetch-task-labels.ts`, `create-task-label.ts`, `update-task-label.ts`, `delete-task-label.ts`, `fetch-my-focus.ts` | Subset of `types/index.ts` (lines 488–680: `Project*`, `Task*`, `Subtask*`, `Milestone*`, `MyFocusResponse`) | `_auth/my-focus.tsx` (243)<br>`_auth/archived.tsx` (369)<br>`_auth/projects/$projectId.tsx` (237)<br>`_auth/projects/$projectId_.tasks.$taskKey.tsx`<br>`_auth/projects/-components/{markdown-editor,project-board,project-header,project-milestones,project-table,task-board-card,task-detail-sheet,task-detail-view,task-labels-picker,task-properties,task-subtasks}.tsx` | `components/new-project-dialog.tsx` (230)<br>`components/shared/task-priority-indicator.tsx`<br>`lib/task-constants.ts`<br>`lib/suggest-project-key.ts` |
| **`uptime`** | `fetch-uptime-overview.ts`, `fetch-uptime-projects.ts`, `fetch-uptime-project.ts`, `create-uptime-project.ts`, `update-uptime-project.ts`, `delete-uptime-project.ts`, `create-uptime-service.ts`, `update-uptime-service.ts`, `delete-uptime-service.ts`, `fetch-uptime-monitors.ts`, `fetch-uptime-monitor.ts`, `create-uptime-monitor.ts`, `update-uptime-monitor.ts`, `delete-uptime-monitor.ts`, `pause-uptime-monitor.ts`, `resume-uptime-monitor.ts`, `bulk-uptime-monitors.ts`, `fetch-uptime-monitor-metrics.ts`, `fetch-uptime-tags.ts`, `fetch-uptime-incidents.ts`, `fetch-uptime-incident.ts`, `create-uptime-incident.ts`, `resolve-uptime-incident.ts`, `add-uptime-incident-note.ts` | `types/uptime.ts` (718) | `_auth/uptime.tsx`, `_auth/uptime/index.tsx` (447)<br>`_auth/uptime/projects{.tsx,/index.tsx,/$projectId.tsx}` (232, 370)<br>`_auth/uptime/projects/-components/{project-modal,service-modal}.tsx`<br>`_auth/uptime/monitors{.tsx,/index.tsx,/$monitorId.tsx}` (642, 696)<br>`_auth/uptime/monitors/-components/{assertion-builder,bulk-tag-modal,columns,monitor-actions,monitor-card,monitor-form-adapter,monitor-modal}.tsx`<br>`_auth/uptime/incidents{.tsx,/index.tsx,/$incidentId.tsx}` (304, 311)<br>`_auth/uptime/incidents/-components/create-incident-modal.tsx` | `components/shared/health-badge.tsx` |
| **`platform`** | `http-client.ts`, `service-error.ts`, `types.ts` | `types/index.ts` (`SidebarNavItem`, `UserResponse`), `types/router.d.ts` | `__root.tsx`, `login.tsx`, `_auth.tsx`, `_auth/about.tsx`, `_auth/users/index.tsx`, `_auth/users/-components/columns.tsx`, `_auth/design-system.tsx`, `_auth/-design-system/*` | `components/{app-logo,app-sidebar,login-form,nav-main,nav-user,theme-provider}.tsx`, `components/ui/*`, `components/shared/*`, `hooks/{use-breadcrumbs,use-mobile,use-page-header}.ts`, `lib/{auth-client,cron-validate,date,formatters,utils}.ts` |

---

### 1.2 Oversized Files Above Soft LOC Ceilings

#### Production Files (> 200 UI/Route or > 250–300 Backend/Schema)

| Layer | File | LOC | Ceiling | Primary Seam / Issue |
| --- | --- | --- | --- | --- |
| Backend | `services/prod-seed-service.ts` | 1906 | Exempt if split by domain | Single 1800-LOC function mixing users, backup, tasks, uptime fixtures |
| Backend | `services/uptime-monitors-service.ts` | 750 | 250 | Mixes auth-config crypto/masking, tag sync, CRUD, bulk actions |
| Backend | `services/tasks-service.ts` | 652 | 250 | Mixes row hydration, task CRUD, reordering, subtasks, archiving |
| Backend | `types/uptime-schemas.ts` | 523 | 300 | Single file for projects, services, monitors, assertions, incidents, metrics |
| Backend | `services/backup-jobs-service.ts` | 498 | 250 | Mixes outbound trigger orchestration, stale expiry, state machine, SQLite store |
| Backend | `services/storage-targets-service.ts` | 472 | 250 | Mixes secret masking/encryption, validation, connection test, SQLite store |
| Backend | `services/uptime-worker-service.ts` | 446 | 250 | Mixes queue leasing, probe dispatch, rollup/incident orchestration, SQLite |
| Backend | `services/uptime-metrics-service.ts` | 444 | 250 | Mixes pure availability/percentile math with SQLite rollup queries |
| Backend | `services/uptime-incidents-service.ts` | 434 | 250 | Mixes incident state transitions with SQLite queries |
| Backend | `services/apps-service.ts` | 398 | 250 | Mixes input validation, trigger-token crypto, tag sync, SQLite store |
| Backend | `services/uptime-projects-service.ts` | 326 | 250 | Mixes pure aggregate health computation with projects/services SQLite store |
| Backend | `services/uptime-overview-service.ts` | 309 | 250 | Mixes pure trend/summary shaping with multi-table overview queries |
| Backend | `services/uptime-assertions.ts` | 297 | 250 | Pure assertion evaluator (candidate for split by assertion type or LOC exception) |
| Backend | `services/uptime-probes/http-probe.ts` | 292 | 250 | HTTP probe + auth header + assertion execution |
| Backend | `services/storage-drivers/sftp-driver.ts` | 263 | 250 | SFTP driver (near ceiling; cohesive single adapter) |
| Frontend | `routes/_auth/uptime/monitors/-components/monitor-modal.tsx` | 1176 | 150 | Monolithic modal: form state, all 4 probe type fields, auth fields, assertions |
| Frontend | `types/uptime.ts` | 718 | 300 | All uptime raw/UI types + 6 response mappers in one file |
| Frontend | `routes/_auth/uptime/monitors/$monitorId.tsx` | 696 | 120 (route) | Route file contains full monitor detail page UI, charts, tables |
| Frontend | `types/index.ts` | 681 | 300 | Monolithic types + mappers for platform, backup, and tasks |
| Frontend | `routes/_auth/uptime/monitors/index.tsx` | 642 | 120 (route) | Route file contains full monitors list page, filters, bulk actions |
| Frontend | `routes/_auth/projects/-components/project-table.tsx` | 555 | 150 | Mixes column defs, inline editing, sorting/filtering, table shell |
| Frontend | `routes/_auth/apps/-components/app-modal.tsx` | 501 | 150 | Mixes Zod/form setup, logo upload, schedule fields, dialog chrome |
| Frontend | `routes/_auth/projects/-components/project-milestones.tsx` | 479 | 150 | Mixes milestone CRUD modal/forms with milestone list UI |
| Frontend | `routes/_auth/projects/-components/project-board.tsx` | 455 | 150 | Mixes drag-and-drop / reorder state with board column rendering |
| Frontend | `routes/_auth/uptime/index.tsx` | 447 | 120 (route) | Route file contains full uptime overview dashboard UI |
| Frontend | `routes/_auth/storage-targets/-components/storage-target-modal.tsx` | 410 | 150 | Already extracted `*-fields.tsx` & schema; shell still >200 LOC |
| Frontend | `routes/_auth/index.tsx` | 402 | 120 (route) | Route file contains full Backup Dashboard UI |
| Frontend | `routes/_auth/uptime/projects/$projectId.tsx` | 370 | 120 (route) | Route file contains project detail & services accordion UI |
| Frontend | `routes/_auth/archived.tsx` | 369 | 120 (route) | Route file contains full archived projects/tasks page UI |
| Frontend | `routes/_auth/projects/-components/task-properties.tsx` | 357 | 150 | Mixes status/priority/type/milestone/label/due-date controls |
| Frontend | `routes/_auth/uptime/incidents/$incidentId.tsx` | 311 | 120 (route) | Route file contains incident timeline & note form UI |
| Frontend | `routes/_auth/uptime/incidents/index.tsx` | 304 | 120 (route) | Route file contains incidents list & filters UI |
| Frontend | `routes/_auth/apps/$appId.tsx` | 283 | 120 (route) | Route file contains app detail, keys, backup jobs tabs |
| Frontend | `routes/_auth/my-focus.tsx` | 243 | 120 (route) | Route file contains My Focus sections UI |
| Frontend | `routes/_auth/projects/$projectId.tsx` | 237 | 120 (route) | Route file contains project workspace tabs & overview |
| Frontend | `routes/_auth/uptime/projects/index.tsx` | 232 | 120 (route) | Route file contains uptime projects list UI |

#### Oversized Test Suites (> 400 LOC)

- **Backend**: `storage-targets-routes.test.ts` (1362), `backup-jobs-service.test.ts` (1336), `storage-targets-service.test.ts` (941), `apps-service.test.ts` (835), `uptime-monitors-routes.test.ts` (751), `backup-jobs-routes.test.ts` (747), `tasks-routes.test.ts` (730), `apps-routes.test.ts` (727), `uptime-worker-service.test.ts` (644), `app-keys-service.test.ts` (570), `backup-verification-service.test.ts` (532), `uptime-projects-routes.test.ts` (409).
- **Frontend**: `storage-targets/-index.test.tsx` (1321), `apps/-index.test.tsx` (1147), `apps/-$appId.test.tsx` (791), `projects/-$projectId.task-detail.test.tsx` (784), `services/storage-targets-api.test.ts` (641), `uptime/monitors/-index.test.tsx` (487), `projects/-$projectId.board.test.tsx` (485), `projects/-$projectId.test.tsx` (453), `projects/-$projectId.table.test.tsx` (453), `types/uptime.test.ts` (443), `uptime/monitors/-components/monitor-modal.test.tsx` (411).

---

### 1.3 Cross-File & Circular Dependency Map

1. **Circular Dependency — `apps-service.ts` <-> `backup-jobs-service.ts`**:
   - `apps-service.ts` imports `rejectActiveForApp` from `./backup-jobs-service.js` (called inside `deleteApp()`).
   - `backup-jobs-service.ts` imports `getDecryptedTriggerToken` from `./apps-service.js` (called inside `triggerBackup()`).
   - **Resolution**: Extract `apps.store.ts` and `backup-jobs.store.ts` as lower-level persistence modules. `deleteApp` calls `backupJobsStore.rejectActiveForApp` (or `backup.domain`/`store` directly inside the `backup` module's internal DAG: `apps.store.ts` ← `backup-jobs.store.ts` ← `backup-jobs.service/trigger.ts`, with `deleteApp` orchestrated at `apps` or `backup/index.ts` level so `apps` and `backup-jobs` never form a cycle). Specifically: `apps.store.ts` owns `getDecryptedTriggerToken` (pure DB read + decrypt, zero dependency on `backup-jobs`), while `backup-jobs.store.ts` owns `rejectActiveForApp` (pure DB update, zero dependency on `apps`). Thus `apps` → `backup-jobs.store` and `backup-jobs.trigger` → `apps.store` form a strict DAG!

2. **Reverse Platform-to-Domain Dependency — `auth-service.ts` -> `app-keys-service.ts`**:
   - `auth-service.ts` (`platform`) imports `authenticateAppKey` from `app-keys-service.ts` (`backup`) and exports `requireAppKey`.
   - `requireAppKey` is used **only** by `backup-jobs-routes.ts` and `storage-targets-routes.ts` (plus `require-app-key.test.ts`).
   - **Resolution**: Move `requireAppKey` middleware out of `auth-service.ts` into `modules/backup/app-keys/require-app-key.ts` (re-exported from `modules/backup/index.ts`). `platform/auth/` becomes 100% independent of `modules/backup/`.

3. **Shared Root Entrypoints (Backend)**:
   - `routes/index.ts` mounts all 19 routers under `/api`.
   - `scheduler.ts` imports `triggerBackup`, `scheduleVerification`, `listSchedulableApps` (`backup`) and `executeUptimeSchedulerTick` (`uptime`).
   - `uptime-worker.ts` imports `executeWorkerCycle` (`uptime`).
   - `scripts/{db-seed,db-seed-prod,db-reset,create-user,reset-password}.ts` import `auth-service.ts` and `prod-seed-service.ts`.
   - `db-init-service.ts` owns all DDL/migrations (stays at root, exempt per `AGENTS.md`).

4. **Shared UI & Cross-Feature Consumers (Frontend)**:
   - `components/app-sidebar.tsx` (`platform` shell) imports `fetchProjects` (`tasks`) and `NewProjectDialog` (`tasks`).
   - `routes/_auth/index.tsx` (Backup Dashboard) imports `TriggerBackupDialog`, `fetchApps`, `listStorageTargets`, `fetchDashboardStats` (`backup`).
   - `services/http-client.ts` & `services/service-error.ts` are shared by all frontend API clients.

---

## 2. Phased Execution Strategy & Parallel Shards

```
Phase 0 (Sequential)  ──►  Shared Contracts, Platform Prep & Seed/Barrel Conventions
                              │
        ┌─────────────────────┼─────────────────────┬─────────────────────┐
        ▼                     ▼                     ▼                     ▼
  Shard A: backup       Shard B: tasks        Shard C: uptime       Shard D: platform
  (Phase 1 Parallel)    (Phase 1 Parallel)    (Phase 1 Parallel)    (Phase 1 Parallel)
        │                     │                     │                     │
        └─────────────────────┼─────────────────────┴─────────────────────┘
                              ▼
Phase 2 (Sequential)  ──►  Rewire Entrypoints, Delete Legacy Files & Full Verification
```

### Key Non-Collision Rules for Phase 1
1. **Additive-first migration**: During Phase 1, each shard creates its new files in `modules/<domain>/` and `features/<domain>/` (and `seed/<domain>-seed.ts`). Shards **do NOT edit** shared entrypoints (`routes/index.ts`, `scheduler.ts`, `uptime-worker.ts`, `app-sidebar.tsx`, `types/index.ts`, `prod-seed-service.ts`, or existing `src/routes/*.tsx` outside their domain) — Phase 2 performs the final cutover and legacy deletion.
2. **Backend test imports**: Phase 1 backend tests under `modules/<domain>/` test against `modules/<domain>/index.ts` and `buildApp()` (note: `buildApp()` mounts `routes/index.ts`; route tests that hit HTTP paths will continue to work via `routes/index.ts` during Phase 1 if legacy routes are left intact until Phase 2, OR route tests can mount the module router directly in a local test helper or wait for Phase 2 cutover. To keep every commit green, Phase 1 keeps legacy `src/routes/*` thin-delegating or untouched until Phase 2 rewires `routes/index.ts`!).
3. **Frontend `routes/`**: Each shard owns **only** its own `src/routes/_auth/<domain>/**` files (e.g., Shard A owns `_auth/apps/**`, `_auth/app-keys/**`, `_auth/storage-targets/**`, `_auth/index.tsx`; Shard B owns `_auth/projects/**`, `_auth/my-focus.tsx`, `_auth/archived.tsx`; Shard C owns `_auth/uptime/**`; Shard D owns `_auth/users/**`, `_auth/about.tsx`, `_auth/design-system.tsx`, `login.tsx`, `_auth.tsx`, `__root.tsx`). `routeTree.gen.ts` is regenerated only in Phase 2 (no route additions/removals occur in Phase 1).

---

## 3. Phase 0 — Shared Contracts & Platform Prep (Sequential)

**Goal:** Establish shared infrastructure, barrel conventions, and non-overlapping contracts before launching Phase 1 subagents.

### Deliverables
1. **Backend `platform/` & `seed/` scaffolding**:
   - Create `apps/backend/src/platform/http-client/`? No — backend shared infra stays in `db.ts`, `config/`, `middlewares/`, `utils/` (per `apps/backend/AGENTS.md`: `platform/` or existing root shared dirs) plus `apps/backend/src/platform/auth/` (for `auth-service`, `auth-config-service`, `users`, `health`) and `apps/backend/src/platform/ssrf-guard.ts`.
   - Define `SeedHelpers` / `seed/` directory contract (`apps/backend/src/seed/types.ts` with shared date helpers `subHours`, `subMinutes`, `addDaysUtc`, `floorToHourIso`) so Shards A, B, C, D can each write `seed/<domain>-seed.ts` independently.
2. **Frontend shared HTTP & error contract**:
   - Move/re-export `services/http-client.ts`, `services/service-error.ts`, and `services/types.ts` into `apps/frontend/src/lib/http-client.ts` (or `src/lib/api-client.ts`) and `src/lib/service-error.ts` with temporary re-exports from `services/http-client.ts` and `services/service-error.ts` so all legacy files keep compiling while Phase 1 shards import from `@/lib/http-client` and `@/lib/service-error`.
3. **Cross-feature barrel stubs**:
   - Document exact public exports expected from `@/features/tasks` (`NewProjectDialog`, `fetchProjects`, `Project` type) for `app-sidebar.tsx`, and from `modules/backup/index.ts` (`backupRouter` or individual routers, `triggerBackup`, `scheduleVerification`, `listSchedulableApps`) and `modules/uptime/index.ts` (`uptimeRouter`, `executeUptimeSchedulerTick`, `executeWorkerCycle`) for `scheduler.ts` / `uptime-worker.ts` / `routes/index.ts`.
4. **Verification Gate**: `make check` + `make test` green before branching Phase 1.

---

## 4. Phase 1 — Parallel Domain Shards

### Shard A: `backup` Domain

#### 1. Exact Files Owned & Exclusions
- **Backend Target (`apps/backend/src/modules/backup/`)**:
  - `index.ts` (public facade: routers, `triggerBackup`, `scheduleVerification`, `listSchedulableApps`, `requireAppKey`)
  - `apps/`: `apps.routes.ts`, `apps.domain.ts`, `apps.store.ts`, `apps.schemas.ts`, `logo-store.ts`, `trigger-sender.ts`
  - `app-keys/`: `app-keys.routes.ts`, `app-keys.domain.ts`, `app-keys.store.ts`, `app-keys.schemas.ts`, `require-app-key.ts`
  - `storage-targets/`: `storage-targets.routes.ts`, `storage-targets.domain.ts`, `storage-targets.store.ts`, `storage-targets.schemas.ts`
  - `storage-drivers/`: `index.ts`, `types.ts`, `local-driver.ts`, `s3-driver.ts`, `sftp-driver.ts`, `test-fixtures.ts`
  - `jobs/`: `backup-jobs.routes.ts`, `backup-jobs.domain.ts`, `backup-jobs.store.ts`, `backup-jobs.trigger.ts`, `backup-jobs.schemas.ts`, `backup-download.service.ts`, `backup-verification.service.ts`, `backup-file-verifications.schemas.ts`
  - `dashboard/`: `backup-dashboard.routes.ts`, `backup-dashboard.store.ts`, `backup-dashboard.schemas.ts`
  - `apps/backend/src/seed/backup-seed.ts` (extracted from `prod-seed-service.ts`)
- **Frontend Target (`apps/frontend/src/features/backup/`)**:
  - `index.ts`
  - `api/`: `apps-api.ts`, `app-keys-api.ts`, `storage-targets-api.ts`, `backup-jobs-api.ts`, `backup-dashboard-api.ts` (+ colocated `*-api.test.ts`)
  - `types/`: `app.ts`, `app-key.ts`, `storage-target.ts`, `backup-job.ts`, `backup-dashboard.ts` (incl. `snake_case` → `camelCase` mappers)
  - `schemas/`: `app-form-schema.ts`, `storage-target-form-schema.ts`
  - `hooks/`: `use-revoke-key.ts`
  - `components/`:
    - `apps/`: `apps-page.tsx`, `app-detail-page.tsx`, `app-modal.tsx`, `app-modal-fields.tsx`, `apps-columns.tsx`, `backup-columns.tsx`, `backup-detail-dialog.tsx`, `create-key-dialog.tsx`, `regenerate-trigger-dialog.tsx`, `trigger-backup-dialog.tsx`, `trigger-badge.tsx`
    - `app-keys/`: `global-app-keys-page.tsx`, `app-key-columns.tsx`, `global-app-key-columns.tsx`
    - `storage-targets/`: `storage-targets-page.tsx`, `storage-target-modal.tsx`, `storage-target-columns.tsx`, `s3-fields.tsx`, `sftp-fields.tsx`, `local-fields.tsx`, `sub-component-types.ts`
    - `dashboard/`: `backup-dashboard-page.tsx`, `dashboard-stats-cards.tsx`, `recent-jobs-table.tsx`
  - Frontend Routes Owned (thinned to `<= 100` LOC): `routes/_auth/index.tsx`, `routes/_auth/apps.tsx`, `routes/_auth/apps/index.tsx`, `routes/_auth/apps/$appId.tsx`, `routes/_auth/app-keys/index.tsx`, `routes/_auth/storage-targets/index.tsx` (+ colocated `-*.test.tsx`).
- **Strict Exclusions**: Must NOT edit `modules/tasks/`, `modules/uptime/`, `platform/`, `routes/index.ts`, `scheduler.ts`, `prod-seed-service.ts`, `app-sidebar.tsx`, `types/index.ts`, or `auth-service.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Break `apps` <-> `backup-jobs` cycle**:
  - `apps.store.ts` owns SQLite queries for `apps` + `getDecryptedTriggerToken(appId)`.
  - `backup-jobs.store.ts` owns SQLite queries for `backup_jobs` + `rejectActiveForApp(appId)` + `expireStaleTriggeredJobs(appId)`.
  - `apps.domain.ts` owns `validateAppInput` and pure app mappers; `apps.service` (or `apps/index.ts` orchestration) calls `apps.store.ts`, `app-keys.store.ts`, `logo-store.ts`, and `backup-jobs.store.ts` (strictly acyclic).
  - `backup-jobs.trigger.ts` orchestrates `triggerBackup()` by reading `apps.store.getDecryptedTriggerToken` and calling `trigger-sender.ts` + `backup-jobs.store.ts`.
  - `backup-jobs.domain.ts` extracts pure state-transition guards (`triggered -> in_progress -> success | failed`, terminal state rejection, self-report validation).
- **Split `storage-targets-service.ts` (472 LOC)**:
  - `storage-targets.domain.ts` (~150 LOC): `maskSecret`, `maskTargetSecrets`, type-immutability check, config validation.
  - `storage-targets.store.ts` (~220 LOC): SQLite CRUD + `getStorageTargetWithSecrets` + `testStorageTargetConnection` (delegating to `storage-drivers/`).
- **Frontend splits**:
  - `app-modal.tsx` (501 LOC) → `schemas/app-form-schema.ts` + `components/apps/app-modal.tsx` (~140 LOC) + `app-modal-fields.tsx` (~130 LOC).
  - `storage-target-modal.tsx` (410 LOC) → extract `hooks/use-storage-target-form.ts` (~100 LOC) + `storage-target-modal.tsx` (~150 LOC); keep `s3-fields.tsx`, `sftp-fields.tsx`, `local-fields.tsx`.
  - `routes/_auth/index.tsx` (402 LOC) & `routes/_auth/apps/$appId.tsx` (283 LOC) → thin route adapters (`<= 80` LOC) rendering `BackupDashboardPage` and `AppDetailPage`.
- **Intentional LOC Exception Candidates**:
  - `storage-drivers/sftp-driver.ts` (263 LOC): Single cohesive SSH/SFTP adapter; splitting would leak `ssh2` session lifecycle across files. Record 1-line exception comment per `splitting-rubric.md`.
- **Test Suite Splits (> 400 LOC)**:
  - `storage-targets-routes.test.ts` (1362) → `storage-targets-crud.routes.test.ts`, `storage-targets-secrets.routes.test.ts`, `storage-targets-connection.routes.test.ts`.
  - `backup-jobs-service.test.ts` (1336) → `backup-jobs-trigger.test.ts`, `backup-jobs-lifecycle.test.ts`, `backup-jobs-self-report.test.ts`.
  - `storage-targets-service.test.ts` (941) → `storage-targets.domain.test.ts` (pure masking) + `storage-targets.store.test.ts`.
  - `apps-service.test.ts` (835) & `apps-routes.test.ts` (727) → split by capability (`apps-crud.test.ts`, `apps-tokens-logos.test.ts`).
  - `backup-jobs-routes.test.ts` (747), `app-keys-service.test.ts` (570), `backup-verification-service.test.ts` (532) → split by CRUD vs auth/secrets/verification.
  - Frontend: `storage-targets/-index.test.tsx` (1321), `apps/-index.test.tsx` (1147), `apps/-$appId.test.tsx` (791), `storage-targets-api.test.ts` (641) → split by capability (list/filter, create/edit modal, connection-test/delete, keys/backups tabs).

#### 3. Commit Sequence
1. `refactor(backup): scaffold backend modules/backup types, schemas, and storage-drivers`
2. `refactor(backup): extract apps, app-keys, and requireAppKey without circular imports`
3. `refactor(backup): split storage-targets and backup-jobs into domain, store, and trigger modules`
4. `refactor(backup): add backup-dashboard, verification, download, and backup-seed`
5. `refactor(backup): scaffold frontend features/backup types and resource-grouped apis`
6. `refactor(backup): decompose app-modal, storage-target-modal, and backup pages into features/backup`
7. `refactor(backup): thin backup route adapters and split oversized test suites`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/modules/backup/`
- `pnpm --filter meeatwork-frontend exec vitest run src/features/backup/ src/routes/_auth/apps/ src/routes/_auth/app-keys/ src/routes/_auth/storage-targets/ src/routes/_auth/-index.test.tsx`
- `make check`

---

### Shard B: `tasks` Domain

#### 1. Exact Files Owned & Exclusions
- **Backend Target (`apps/backend/src/modules/tasks/`)**:
  - `index.ts` (public facade: `projectsRouter`, `milestonesRouter`, `tasksRouter`, `subtasksRouter`, `taskLabelsRouter`, `myFocusRouter`)
  - `projects/`: `projects.routes.ts`, `projects.store.ts`, `projects.schemas.ts`
  - `milestones/`: `milestones.routes.ts`, `milestones.store.ts`, `milestones.schemas.ts`
  - `task-labels/`: `task-labels.routes.ts`, `task-labels.store.ts`, `task-labels.schemas.ts`
  - `tasks/`: `tasks.routes.ts`, `subtasks.routes.ts`, `tasks.domain.ts`, `tasks.store.ts`, `subtasks.store.ts`, `tasks.schemas.ts`
  - `my-focus/`: `my-focus.routes.ts`, `my-focus.domain.ts`, `my-focus.store.ts`
  - `apps/backend/src/seed/tasks-seed.ts` (extracted from `prod-seed-service.ts`)
- **Frontend Target (`apps/frontend/src/features/tasks/`)**:
  - `index.ts` (exports `NewProjectDialog`, `fetchProjects`, `Project`, page components)
  - `api/`: `projects-api.ts`, `tasks-api.ts`, `subtasks-api.ts`, `milestones-api.ts`, `task-labels-api.ts`, `my-focus-api.ts` (+ colocated `*-api.test.ts`)
  - `types/`: `project.ts`, `task.ts`, `milestone.ts`, `task-label.ts`, `my-focus.ts`
  - `lib/`: `task-constants.ts`, `suggest-project-key.ts`
  - `hooks/`: `use-project-board.ts`, `use-project-table.ts`
  - `components/`:
    - `new-project-dialog.tsx`, `project-header.tsx`, `markdown-editor.tsx`
    - `board/`: `project-board.tsx`, `task-board-card.tsx`
    - `table/`: `project-table.tsx`, `project-table-columns.tsx`, `project-table-toolbar.tsx`
    - `milestones/`: `project-milestones.tsx`, `milestone-form-dialog.tsx`
    - `task-detail/`: `task-detail-sheet.tsx`, `task-detail-view.tsx`, `task-properties.tsx`, `task-labels-picker.tsx`, `task-subtasks.tsx`, `task-priority-indicator.tsx`
    - `pages/`: `project-workspace-page.tsx`, `task-detail-page.tsx`, `my-focus-page.tsx`, `archived-page.tsx`
  - Frontend Routes Owned (thinned to `<= 100` LOC): `routes/_auth/projects/$projectId.tsx`, `routes/_auth/projects/$projectId_.tasks.$taskKey.tsx`, `routes/_auth/my-focus.tsx`, `routes/_auth/archived.tsx` (+ colocated `-*.test.tsx`).
- **Strict Exclusions**: Must NOT edit `modules/backup/`, `modules/uptime/`, `platform/`, `routes/index.ts`, `prod-seed-service.ts`, `app-sidebar.tsx`, or `types/index.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Split `tasks-service.ts` (652 LOC)**:
  - `tasks.domain.ts` (~120 LOC): Pure `hydrateTaskRecord`, `hydrateTaskWithProjectRecord`, `KEY-number` formatting, task-key parsing, status/priority invariants.
  - `tasks.store.ts` (~240 LOC): Task CRUD, `reorderTasks`, `archiveDoneTasks`, `listArchivedTasks` (`db.transaction`).
  - `subtasks.store.ts` (~90 LOC): `createSubtask`, `updateSubtask`, `deleteSubtask`.
  - `my-focus.domain.ts` + `my-focus.store.ts`: Separate bucket classification (`Overdue`, `In progress`/`Testing`, `Due in 7 days`) from SQLite query; `my-focus.store.ts` uses `tasks.domain.hydrateTaskWithProjectRecord` (no cross-store import needed).
- **Frontend splits**:
  - `project-table.tsx` (555 LOC) → `project-table-columns.tsx` (~160 LOC) + `project-table-toolbar.tsx` (~100 LOC) + `use-project-table.ts` (~100 LOC) + `project-table.tsx` (~140 LOC).
  - `project-milestones.tsx` (479 LOC) → `milestone-form-dialog.tsx` (~150 LOC) + `project-milestones.tsx` (~150 LOC).
  - `project-board.tsx` (455 LOC) → `use-project-board.ts` (~130 LOC) + `project-board.tsx` (~150 LOC).
  - `task-properties.tsx` (357 LOC) → `task-properties.tsx` (layout/group composition, ~150 LOC) + sub-controls or `use-task-properties` hook; `task-labels-picker.tsx` (295 LOC) → extract label creation form/popover (~120 LOC).
  - `routes/_auth/archived.tsx` (369 LOC), `routes/_auth/my-focus.tsx` (243 LOC), `routes/_auth/projects/$projectId.tsx` (237 LOC) → thin route adapters (`<= 80` LOC) rendering `ArchivedPage`, `MyFocusPage`, `ProjectWorkspacePage`.
- **Test Suite Splits (> 400 LOC)**:
  - Backend: `tasks-routes.test.ts` (730) → `tasks-crud.routes.test.ts`, `tasks-reorder-archive.routes.test.ts`, `subtasks.routes.test.ts`.
  - Frontend: `-$projectId.task-detail.test.tsx` (784), `-$projectId.board.test.tsx` (485), `-$projectId.test.tsx` (453), `-$projectId.table.test.tsx` (453) → split by capability (detail/subtasks vs labels/properties, board columns vs DnD/reorder, table filters vs inline actions).

#### 3. Commit Sequence
1. `refactor(tasks): scaffold backend modules/tasks schemas, domain hydration, and stores`
2. `refactor(tasks): add tasks routes, index facade, and tasks-seed`
3. `refactor(tasks): scaffold frontend features/tasks types, lib, and resource-grouped apis`
4. `refactor(tasks): decompose project-table, project-board, milestones, and task-detail into features/tasks`
5. `refactor(tasks): thin tasks route adapters and split oversized test suites`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/modules/tasks/`
- `pnpm --filter meeatwork-frontend exec vitest run src/features/tasks/ src/routes/_auth/projects/ src/routes/_auth/-my-focus.test.tsx src/routes/_auth/-archived.test.tsx`
- `make check`

---

### Shard C: `uptime` Domain

#### 1. Exact Files Owned & Exclusions
- **Backend Target (`apps/backend/src/modules/uptime/`)**:
  - `index.ts` (public facade: routers, `executeUptimeSchedulerTick`, `executeWorkerCycle`)
  - `schemas/`: `projects.schemas.ts`, `monitors.schemas.ts`, `incidents.schemas.ts`, `metrics.schemas.ts` (split from 523-LOC `uptime-schemas.ts`)
  - `projects/`: `uptime-projects.routes.ts`, `uptime-projects.domain.ts`, `uptime-projects.store.ts`
  - `monitors/`: `uptime-monitors.routes.ts`, `uptime-monitors.domain.ts`, `uptime-monitors-auth.ts`, `uptime-monitors.store.ts`, `uptime-tags.store.ts`
  - `incidents/`: `uptime-incidents.routes.ts`, `uptime-incidents.domain.ts`, `uptime-incidents.store.ts`
  - `metrics/`: `uptime-metrics.domain.ts`, `uptime-metrics.store.ts`, `uptime-overview.routes.ts`, `uptime-overview.store.ts`
  - `worker/`: `uptime-scheduler.service.ts`, `uptime-worker.service.ts`, `uptime-retention.service.ts`, `uptime-assertions.ts`
  - `uptime-probes/`: `index.ts`, `types.ts`, `http-probe.ts`, `tcp-probe.ts`, `dns-probe.ts`, `ssl-probe.ts`
  - `apps/backend/src/seed/uptime-seed.ts` (extracted from `prod-seed-service.ts`)
- **Frontend Target (`apps/frontend/src/features/uptime/`)**:
  - `index.ts`
  - `api/`: `uptime-overview-api.ts`, `uptime-projects-api.ts`, `uptime-monitors-api.ts`, `uptime-incidents-api.ts` (+ colocated `*-api.test.ts`)
  - `types/`: `monitor.ts`, `project.ts`, `incident.ts`, `overview.ts` (split from 718-LOC `types/uptime.ts`, with colocated mappers)
  - `schemas/`: `monitor-form-adapter.ts` (+ `monitor-form-adapter.test.ts`)
  - `components/`:
    - `shared/`: `health-badge.tsx`
    - `overview/`: `uptime-overview-page.tsx`, `fleet-summary-cards.tsx`, `response-trend-chart.tsx`
    - `projects/`: `uptime-projects-page.tsx`, `uptime-project-detail-page.tsx`, `project-modal.tsx`, `service-modal.tsx`
    - `monitors/`: `uptime-monitors-page.tsx`, `uptime-monitor-detail-page.tsx`, `monitor-modal.tsx`, `http-fields.tsx`, `tcp-fields.tsx`, `dns-fields.tsx`, `ssl-fields.tsx`, `monitor-auth-fields.tsx`, `assertion-builder.tsx`, `bulk-tag-modal.tsx`, `columns.tsx`, `monitor-actions.ts`, `monitor-card.tsx`
    - `incidents/`: `uptime-incidents-page.tsx`, `uptime-incident-detail-page.tsx`, `create-incident-modal.tsx`
  - Frontend Routes Owned (thinned to `<= 100` LOC): `routes/_auth/uptime.tsx`, `routes/_auth/uptime/index.tsx`, `routes/_auth/uptime/projects{.tsx,/index.tsx,/$projectId.tsx}`, `routes/_auth/uptime/monitors{.tsx,/index.tsx,/$monitorId.tsx}`, `routes/_auth/uptime/incidents{.tsx,/index.tsx,/$incidentId.tsx}` (+ colocated `-*.test.tsx`).
- **Strict Exclusions**: Must NOT edit `modules/backup/`, `modules/tasks/`, `platform/`, `routes/index.ts`, `scheduler.ts`, `uptime-worker.ts`, `prod-seed-service.ts`, or `types/index.ts`.

#### 2. Splitting & Deep-Module Decisions
- **Split `uptime-monitors-service.ts` (750 LOC)**:
  - `uptime-monitors-auth.ts` (~120 LOC): `maskAuthConfig`, `encryptAuthConfig`, `decryptAuthConfig`, `mergeAuthConfig`, `isMaskedPlaceholder`.
  - `uptime-tags.store.ts` (~70 LOC): `syncMonitorTags`, `getMonitorTags`, `listUptimeTags`.
  - `uptime-monitors.domain.ts` (~100 LOC): pure row→record hydration and filter/config normalization.
  - `uptime-monitors.store.ts` (~240 LOC): monitor CRUD, pause/resume, bulk actions.
- **Split `uptime-metrics-service.ts` (444 LOC), `uptime-incidents-service.ts` (434 LOC), `uptime-projects-service.ts` (326 LOC), `uptime-overview-service.ts` (309 LOC), `uptime-worker-service.ts` (446 LOC)**:
  - Each separates pure Functional Core (`*.domain.ts`: `computeAggregateHealth`, `calculateAvailability`, percentile/rollup math, incident state-transition rules) from SQLite persistence (`*.store.ts`).
  - `uptime-worker.service.ts` splits queue leasing (`uptime-queue.store.ts`, ~150 LOC) from cycle execution (`uptime-worker.service.ts`, ~200 LOC).
- **Split `uptime-schemas.ts` (523 LOC)**:
  - Split by resource into `projects.schemas.ts`, `monitors.schemas.ts`, `incidents.schemas.ts`, `metrics.schemas.ts` (each `<= 220` LOC).
- **Intentional LOC Exception Candidates**:
  - `uptime-assertions.ts` (297 LOC): Pure, side-effect-free evaluator with 5 assertion kinds; flat switch with shallow nesting. Can stay cohesive with an exception comment, or split only if a new assertion type is added.
  - `uptime-probes/http-probe.ts` (292 LOC): Single cohesive HTTP probe + SSRF-safe fetch + assertion pass; keeping request/response timing together avoids leaking fetch state.
- **Frontend `monitor-modal.tsx` (1176 LOC) & route splits**:
  - Decompose `monitor-modal.tsx` into `http-fields.tsx`, `tcp-fields.tsx`, `dns-fields.tsx`, `ssl-fields.tsx`, `monitor-auth-fields.tsx`, and a slim `monitor-modal.tsx` shell (~150 LOC).
  - Extract `uptime/monitors/$monitorId.tsx` (696 LOC), `uptime/monitors/index.tsx` (642 LOC), `uptime/index.tsx` (447 LOC), `uptime/projects/$projectId.tsx` (370 LOC), `uptime/incidents/$incidentId.tsx` (311 LOC), `uptime/incidents/index.tsx` (304 LOC) into `features/uptime/components/**` pages, leaving `<= 80` LOC route adapters.
- **Test Suite Splits (> 400 LOC)**:
  - Backend: `uptime-monitors-routes.test.ts` (751) → `uptime-monitors-crud.routes.test.ts`, `uptime-monitors-bulk-tags.routes.test.ts`; `uptime-worker-service.test.ts` (644) → `uptime-worker-lease.test.ts`, `uptime-worker-execution.test.ts`; `uptime-projects-routes.test.ts` (409) → split projects vs services.
  - Frontend: `types/uptime.test.ts` (443) → split alongside `types/{monitor,project,incident,overview}.test.ts`; `uptime/monitors/-index.test.tsx` (487) & `monitor-modal.test.tsx` (411) → split by probe type / bulk actions.

#### 3. Commit Sequence
1. `refactor(uptime): split uptime-schemas by resource and scaffold modules/uptime`
2. `refactor(uptime): separate domain logic and stores for projects, monitors, incidents, and metrics`
3. `refactor(uptime): migrate probes, assertions, scheduler, worker, and uptime-seed`
4. `refactor(uptime): scaffold frontend features/uptime types, schemas, and resource-grouped apis`
5. `refactor(uptime): decompose monitor-modal into variant field sections and extract uptime pages`
6. `refactor(uptime): thin uptime route adapters and split oversized test suites`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/modules/uptime/`
- `pnpm --filter meeatwork-frontend exec vitest run src/features/uptime/ src/routes/_auth/uptime/`
- `make check`

---

### Shard D: `platform` & Cross-Cutting Shell

#### 1. Exact Files Owned & Exclusions
- **Backend Target (`apps/backend/src/platform/`)**:
  - `index.ts` (exports `healthRouter`, `authRouter`, `usersRouter`, `requireAuth`, `seedOwner`, `createUser`, `resetPassword`, `listUsers`, `validateUrlNotSSRF`, `validateHostNotSSRF`)
  - `auth/`: `auth.routes.ts`, `auth-service.ts` (with `requireAppKey` removed — sole importer of `better-auth`), `auth-config-service.ts`, `users.routes.ts`, `auth.schemas.ts`
  - `health/`: `health.routes.ts`, `health-service.ts`, `health.schemas.ts`
  - `security/`: `ssrf-guard.ts` (+ `ssrf-guard.test.ts`)
  - `apps/backend/src/seed/`: `users-seed.ts`, `types.ts`, `prod-seed.ts` (orchestrator that will call `backup-seed`, `tasks-seed`, `uptime-seed`, `users-seed` in Phase 2)
- **Frontend Target (Shared Primitives & App Shell)**:
  - `components/shared/` (remove domain-specific `app-key-columns.tsx`, `trigger-badge.tsx`, `health-badge.tsx`, `task-priority-indicator.tsx` — leave deletion to Phase 2 after Shards A/B/C finish)
  - `components/layout/`: `app-sidebar.tsx`, `nav-main.tsx`, `nav-user.tsx`, `app-logo.tsx`, `theme-provider.tsx`
  - `features/auth/` (or `components/auth/`): `login-form.tsx`, `users-page.tsx`, `users-columns.tsx`
  - `types/platform.ts` (`SidebarNavItem`, `UserResponse`)
  - Frontend Routes Owned: `routes/__root.tsx`, `routes/login.tsx`, `routes/_auth.tsx`, `routes/_auth/about.tsx`, `routes/_auth/users/index.tsx`, `routes/_auth/design-system.tsx` (+ `-design-system/*`, `-auth.test.tsx`, `-login.test.tsx`, `-404-and-error-boundary.test.tsx`).
- **Strict Exclusions**: Must NOT edit `modules/{backup,tasks,uptime}/`, `features/{backup,tasks,uptime}/`, `routes/index.ts`, `scheduler.ts`, `uptime-worker.ts`, or delete legacy domain files until Phase 2.

#### 2. Splitting & Deep-Module Decisions
- **Preserve ADR-0001**: `platform/auth/auth-service.ts` remains the sole importer of `better-auth` and owns `seedOwner`, `createUser`, `resetPassword`, `listUsers`, `requireAuth`, `handler`. Removing `requireAppKey` eliminates the `platform -> backup` reverse dependency.
- **Seed split**: `seed/users-seed.ts` (~60 LOC) extracts `seedMockUsers()` + `clearExistingData()` from `prod-seed-service.ts`.
- **Design System**: `routes/_auth/-design-system/*.tsx` are showcase/dev-only sections; keep as-is (`-` prefix ignored by TanStack Router).

#### 3. Commit Sequence
1. `refactor(platform): move auth, users, health, and ssrf-guard into platform/`
2. `refactor(platform): extract users-seed and prod-seed orchestrator scaffold`
3. `refactor(platform): organize frontend layout, auth/users feature, and shared platform types`

#### 4. Verification Gates
- `pnpm --filter meeatwork-backend exec vitest run src/platform/`
- `pnpm --filter meeatwork-frontend exec vitest run src/components/ src/routes/_auth/users/ src/routes/-auth.test.tsx src/routes/-login.test.tsx`
- `make check`

---

## 5. Phase 2 — Integration, Cleanup & Verification (Sequential)

Once Shards A, B, C, and D are complete and their shard gates pass, execute Phase 2 sequentially:

1. **Rewire Backend Entrypoints**:
   - Update `apps/backend/src/routes/index.ts` to mount routers exported by `modules/backup/index.ts`, `modules/tasks/index.ts`, `modules/uptime/index.ts`, and `platform/index.ts`.
   - Update `apps/backend/src/scheduler.ts` to import from `modules/backup/index.js` and `modules/uptime/index.js`.
   - Update `apps/backend/src/uptime-worker.ts` to import from `modules/uptime/index.js`.
   - Update `apps/backend/src/scripts/*.ts` to import from `platform/index.js` and `seed/prod-seed.js`.
   - Update `apps/backend/src/seed/prod-seed.ts` to compose `users-seed`, `backup-seed`, `tasks-seed`, and `uptime-seed`.
2. **Rewire Frontend Shell & Regenerate Router**:
   - Update `apps/frontend/src/components/app-sidebar.tsx` (or `components/layout/app-sidebar.tsx`) to import `NewProjectDialog`, `fetchProjects`, `Project` from `@/features/tasks`.
   - Run Vite/TanStack Router build or dev typegen to verify `routeTree.gen.ts` is unchanged/clean.
3. **Delete Emptied Legacy Files**:
   - Remove migrated files in `apps/backend/src/routes/*-routes.ts` (except `index.ts`), `apps/backend/src/services/*`, `apps/backend/src/types/*`.
   - Remove migrated files in `apps/frontend/src/services/*`, `apps/frontend/src/types/index.ts`, `apps/frontend/src/types/uptime.ts`, route-local `-components/`, and domain-specific files moved out of `components/shared/`, `hooks/`, `lib/`.
4. **Architecture & Boundary Audit**:
   - Verify zero circular imports (`npx madge --circular --extensions ts,tsx apps/backend/src apps/frontend/src` or equivalent check).
   - Verify zero cross-domain deep imports (only `modules/<domain>/index.ts` and `@/features/<domain>`).
   - Verify `db.ts` is sole `better-sqlite3` importer and `auth-service.ts` is sole `better-auth` importer.
5. **Final Verification Gates**:
   - `make check` (`typecheck` + `lint` + `format-check`)
   - `make test` (full backend + frontend Vitest suites)
   - `make build` (production build for both apps)

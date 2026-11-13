---
name: modular-architecture
description: Design, structure, and split backend modules and frontend features using domain-first vertical slices, Functional Core + Deep Module boundaries, SOLID principles, and soft file-size ceilings. Use when creating a new domain, feature, route, service, or UI component; splitting oversized files, modals, forms, or test suites; reviewing module boundaries or circular dependencies; or applying the scoped boy-scout rule to legacy code.
---

# Modular Architecture

Structure MeeAtWork into **domain-first vertical modules** built as **deep modules** with low code per file, clean SOLID seams, and explicit domain isolation.

This skill composes with:
- `codebase-design` — architecture vocabulary (**module**, **interface**, **depth**, **seam**, **adapter**, **leverage**, **locality**) and the deletion test.
- `domain-modeling` — canonical terms in [`GLOSSARY.md`](../../../GLOSSARY.md) and architecture decisions in [`docs/adr/`](../../../docs/adr/).

## Domains & Platform Boundary

Every feature belongs to one bounded context in `GLOSSARY.md` or to cross-cutting `platform/`:

| Context | Backend root (`src/modules/`) | Frontend root (`src/features/`) | Owns |
| --- | --- | --- | --- |
| `backup` | `modules/backup/` | `features/backup/` | Apps, App Keys, Trigger Tokens, Storage Targets, Backup Jobs, Verifications, `storage-drivers/` |
| `tasks` | `modules/tasks/` | `features/tasks/` | Projects, Tasks, Subtasks, Milestones, Task Labels, My Focus |
| `uptime` | `modules/uptime/` | `features/uptime/` | Uptime Projects, Services, Monitors, Assertions, Check Cycles, Incidents, Metrics, `uptime-probes/` |
| `platform` | `platform/` (and shared root infra) | `components/{ui,shared}/`, `lib/`, `hooks/` | DB connection, Better Auth, users, health, config, middlewares, app shell, design-system primitives |

## Workflow

1. **Check domain language & ADRs**: Confirm terminology in `GLOSSARY.md` and read any relevant ADRs (`ADR-0001` auth/db seam, `ADR-0003` two-layer routes, `ADR-0012` tasks lifecycle, `ADR-0013` uptime queue).
2. **Choose placement**: Place new backend code in `apps/backend/src/modules/<domain>/` and new frontend code in `apps/frontend/src/features/<domain>/` (with only thin route adapters in `src/routes/`).
3. **Design internal seams before writing files**:
   - Backend → read [Backend Modules](references/backend-modules.md) (Functional Core `*.domain.ts`, concrete SQLite `*.store.ts`, narrow `index.ts` facade, formal ports only for 2+ variants or external I/O).
   - Frontend → read [Frontend Features](references/frontend-features.md) (resource-grouped `api/`, colocated `types/`, schema/adapter/sub-form splits, thin routes).
4. **Apply size & split criteria**: Consult [Splitting Rubric](references/splitting-rubric.md) to keep files under soft LOC ceilings without creating shallow pass-through wrappers.
5. **Apply the scoped boy-scout rule on legacy edits**:
   - **New features / new endpoints**: Always build in `modules/<domain>/` or `features/<domain>/` under soft LOC ceilings.
   - **Localized bugfixes or copy tweaks in legacy files**: Stay surgical (`quick-change`); keep one logical change per commit.
   - **Feature additions touching oversized legacy files**: Extract the new/changed cohesive slice into the target structure, or precede the feature with a dedicated `refactor` commit.
6. **Verify boundaries & quality gates**:
   - Confirm cross-domain imports touch only another domain's `index.ts` barrel (or `platform/`) and the dependency graph is acyclic.
   - Keep tests targeted at the module's public **interface**, then run targeted Vitest + `make check`.

## Reference Map

- **[Splitting Rubric](references/splitting-rubric.md)** — Soft LOC targets, SOLID/cohesion split triggers, deep-module guardrails against shallow wrappers, and test/seed splitting rules.
- **[Backend Modules](references/backend-modules.md)** — `modules/<domain>/` layout, Functional Core + SQLite Store + Ports/Adapters, SOLID mapping, cycle prevention, and ADR alignment.
- **[Frontend Features](references/frontend-features.md)** — `features/<domain>/` layout, thin `routes/` adapters, resource-grouped `*-api.ts` contract, and modal/form/table decomposition.

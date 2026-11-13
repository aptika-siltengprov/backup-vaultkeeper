# Backend Modules (Functional Core + Deep Module Facade)

Model backend features as **vertical domain modules** with a narrow public facade, pure domain core, concrete SQLite stores, and ports only at real multi-adapter or external I/O seams.

## Target Directory Layout

```text
apps/backend/src/
├── platform/                       # Cross-domain infrastructure (or existing root shared dirs: config/, middlewares/, utils/, db.ts)
└── modules/
    ├── backup/                     # Apps, App Keys, Storage Targets, Backup Jobs, Verifications
    │   ├── index.ts                # Public deep-module facade (narrow interface)
    │   ├── apps/                   # Resource slice when a domain has multiple resources
    │   │   ├── apps.routes.ts
    │   │   ├── apps.domain.ts
    │   │   ├── apps.store.ts
    │   │   └── apps.schemas.ts
    │   └── storage-drivers/        # Real port + 3 adapters (local, s3, sftp)
    ├── tasks/                      # Projects, Tasks, Subtasks, Milestones, Task Labels, My Focus
    └── uptime/                     # Uptime Projects, Services, Monitors, Incidents, Metrics, uptime-probes/
```

*(Existing flat `src/routes/`, `src/services/`, and `src/types/` coexist during gradual boy-scout migration; build all new domains/features in `src/modules/<domain>/`.)*

## Layer Roles Inside a Module

| File Role | Responsibility | Allowed Dependencies | Forbidden |
| --- | --- | --- | --- |
| `index.ts` | Public facade exporting the narrow module interface used by routes, `scheduler.ts`, workers, or other domains | Internal domain/store/adapters | Exposing raw SQL row types or internal store helpers |
| `*.routes.ts` | Express 5 HTTP adapter (`parseOrThrow`, `parseId`, `wrap()`, status codes, multer middleware) | `*.schemas.ts`, domain `index.ts`, `platform` auth/middlewares | Raw SQL, `better-sqlite3`, business state rules, controller layer (`ADR-0003`) |
| `*.domain.ts` | **Functional Core**: state transitions, invariants, masking, formatting, row→record mapping, calculations | Pure TypeScript, `AppError`, `*.schemas.ts` | `db.ts`, `better-sqlite3`, Express types, network/disk I/O |
| `*.store.ts` | Concrete SQLite queries and synchronous `db.transaction(() => ...)` blocks | `db.ts`, `*.domain.ts` mappers, `*.schemas.ts` | Async calls inside transactions, HTTP types, abstract `IRepository` interfaces |
| `ports.ts` + `<adapters>/` | Swappable I/O adapters when 2+ variants or external boundaries exist (`storage-drivers/`, `uptime-probes/`, webhook sender) | Domain types, third-party SDKs (`ssh2`, `@aws-sdk/client-s3`) | Business policy orchestration |
| `*.schemas.ts` | Zod validation schemas and public DTO/record types | `zod` | Runtime side effects |

## Applying SOLID Without OOP Boilerplate

- **Single Responsibility**: Keep HTTP (`*.routes.ts`), pure policy (`*.domain.ts`), and persistence (`*.store.ts`) separate. If a store file handles multiple independent aggregates, split by resource (`monitors.store.ts`, `incidents.store.ts`).
- **Open/Closed**: Implement variant behavior (`s3`/`sftp`/`local`, `http`/`tcp`/`dns`/`ssl`) as isolated adapters behind a discriminated union or `ports.ts` registry map so adding a type adds a file rather than editing core branches.
- **Liskov Substitution**: Every adapter in `ports.ts` fulfills the same return union, timeout/error contract, and SSRF/path-safety guarantees.
- **Interface Segregation**: Export task-focused functions and narrow summary types from `modules/<domain>/index.ts`. Do not expose internal `*Row` interfaces across module seams.
- **Dependency Inversion**: Inject external I/O ports (probes, storage drivers, outbound HTTP senders, clock/config) into orchestrators for testing; keep pure domain functions operating on plain data values rather than DB handles.

## Cross-Domain & Dependency Rules

1. **Public facade only**: Cross-domain callers (e.g., dashboard overview or CLI scripts) import only from `modules/<domain>/index.ts` or `platform/`. Never import another domain's `*.store.ts`, `*.domain.ts`, or query its SQL tables directly.
2. **Acyclic module graph**: Dependency arrows must form a DAG:
   - `routes` / `scheduler` / `worker` → `modules/<domain>/index.ts` → `*.domain.ts` / `*.store.ts` / `ports`
   - Never create mutual imports between two modules (e.g., avoid `apps` importing `backup-jobs` while `backup-jobs` imports `apps`). Break cycles by extracting shared pure rules into `*.domain.ts`, extracting shared queries into a lower-level store helper, or composing both in an upper orchestrator.
3. **ADR Invariants Preserved**:
   - `db.ts` remains the sole importer of `better-sqlite3` (`ADR-0001`).
   - `auth-service` remains the sole importer of `better-auth` (`ADR-0001`).
   - Synchronous `wrap()` + two-layer `routes -> module` with zero controller pass-throughs (`ADR-0003`).
   - Domains share the SQLite DB without cross-domain foreign keys (`ADR-0012`, `ADR-0013`).

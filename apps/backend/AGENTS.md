# Backend Agent Guidelines (meeatwork-backend)

Conventions and rules for `apps/backend` (Express 5 API + background scheduler).

## Architecture

- **Entry points**: `src/server.ts` (HTTP API server), `src/scheduler.ts` (cron scheduler process, ADR-0011), `src/uptime-worker.ts` (uptime check worker, ADR-0013).
- **Target vertical domain modules**: Place new domains/features (`backup`, `tasks`, `uptime`) in `src/modules/<domain>/` with a narrow `index.ts` facade, `*.routes.ts` (HTTP adapter), `*.domain.ts` (pure Functional Core, no DB/HTTP), `*.store.ts` (concrete SQLite queries/transactions), `*.schemas.ts`, and `ports.ts` + adapters only where 2+ implementations or external I/O boundaries exist (e.g. `storage-drivers/`, `uptime-probes/`). See the `modular-architecture` skill when creating, structuring, or splitting modules.
- **Two-layer HTTP pattern**: Routes handle HTTP concerns (param parsing, status codes, middleware) and call domain facades/services directly. No controller layer (ADR-0003).
- **Cross-domain & platform boundaries**: Shared infra (`db.ts`, `auth`, `users`, `health`, `config`, `middlewares`, `utils`) lives in `src/platform/` or root shared folders. Domains import only from `platform/` or another domain's `index.ts` barrel — never internal `*.store.ts`, `*.domain.ts`, or SQL tables. Module imports must form a DAG (zero circular imports).
- **Legacy coexistence**: Existing flat `src/routes/`, `src/services/`, and `src/types/` remain valid until migrated via the scoped boy-scout rule (surgical bugfixes stay in place; feature work extracts the touched/new cohesive slice or splits a dedicated `refactor` commit first).
- **Database**: SQLite via `src/db.ts` only; never import `better-sqlite3` elsewhere. Append-only migrations in `src/db-init-service.ts` (exempt from file-size limits); split `prod-seed` fixtures by domain (`seed/<domain>-seed.ts`).
- **CLI scripts**: `src/scripts/` delegate to domain facades/services for migrations, seeds, and user management.

## Tech Stack

| Component       | Library / Tool                                      |
| --------------- | --------------------------------------------------- |
| Runtime         | Node.js (ESM NodeNext, `"type": "module"`)          |
| Framework       | Express 5                                           |
| Database        | better-sqlite3 (SQLite)                             |
| Auth            | Better Auth                                         |
| Validation      | Zod 4                                               |
| Scheduler       | node-cron                                           |
| Logging & Ops   | Winston, Morgan, Helmet, express-rate-limit, multer |
| Storage Clients | AWS SDK S3, ssh2 (SFTP), local filesystem           |
| Testing         | Vitest 4, supertest                                 |

## Commands

Run from repo root or package directory (`apps/backend`):

```bash
# From workspace root:
pnpm --filter meeatwork-backend run dev
pnpm --filter meeatwork-backend run build
pnpm --filter meeatwork-backend run typecheck
pnpm --filter meeatwork-backend run lint
pnpm --filter meeatwork-backend run test
pnpm --filter meeatwork-backend exec vitest run <path> # single test
pnpm --filter meeatwork-backend run dev:scheduler
pnpm --filter meeatwork-backend run db:migrate
pnpm --filter meeatwork-backend run db:seed
pnpm --filter meeatwork-backend run db:seed:mock # seeds production mock dataset
pnpm --filter meeatwork-backend run db:reset
pnpm --filter meeatwork-backend run user:create
pnpm --filter meeatwork-backend run user:reset-password
```

## Conventions

- **Synchronous handler wrapping**: Use `wrap()` from `utils/wrap.ts` for synchronous route handlers so thrown `AppError`s route to `next(error)`. (Express 5 automatically catches unhandled promise rejections in `async` handlers).
- **Route authorization**: Every route under `/api` must explicitly mount either `requireAuth` (operator sessions via Better Auth cookie) or `requireAppKey` (client apps via `Authorization: Bearer <key>`, setting `req.appId`). Only `/health` is public.
- **Input validation & ID parsing**: Validate route request bodies using `parseOrThrow(schema, req.body)` from `utils/validation.ts` (throws 400 `AppError` with field-level errors). Parse route and query IDs using `parseId(val, label)` from `utils/validation.ts` (enforces positive integer, throws 400). Never use raw `isNaN()` checks.
- **Database & transactions**: Sole `better-sqlite3` import is `db.ts`. Multi-statement mutations must wrap in `db.transaction(() => { ... })()`. **Never pass `async` functions to `db.transaction()`** — better-sqlite3 transactions are strictly synchronous; run network, disk, and crypto calls before or after the transaction.
- **Soft deletion**: `apps` and `storage_targets` use soft deletion (`deleted_at TEXT`). Every query selecting, reading, or verifying existence must filter `WHERE deleted_at IS NULL`. Schema changes go in `db-init-service.ts` as idempotent migration steps; never edit existing migration steps.
- **Error handling**: Throw `AppError` from `utils/app-error.ts`. Global handler in `middlewares/error-handler.ts` catches and formats errors.
- **Logging**: Shared `logger` from `utils/logger.ts`. No `console.log`. Winston logs colorized text in development, JSON in production.
- **Env vars**: Read only in `config/index.ts` via `getEnvVar()`. Add new env vars there with default or required, and mirror in `apps/backend/.env.example`, `.env.test`, and `compose*.yaml`.
- **File extensions**: Use `.js` in import paths (`import { foo } from './bar.js'`) — NodeNext.
- **New modules & routes**: Build new features in `src/modules/<domain>/` (`index.ts` facade, `*.routes.ts`, `*.domain.ts`, `*.store.ts`, `*.schemas.ts`) and mount the router in `routes/index.ts` under `/api`. Separate pure domain logic (`*.domain.ts`, zero DB/HTTP) from concrete SQLite stores (`*.store.ts`); add formal `ports.ts` + adapters only when 2+ variants or external I/O seams exist.
- **File size & splitting**: Target `<= 200–250` LOC for domain/store/adapter files, `<= 300` LOC for schemas, and `<= 350–400` LOC for test suites (test at the module facade; split oversized suites by capability). Never create single-adapter repository interfaces or pass-through wrappers; see the `modular-architecture` skill.
- **Secrets**: Trigger tokens encrypted at rest (ADR-0007); App Keys bcrypt-hashed, shown once. Storage-target secrets are masked in operator-facing responses and returned unmasked only through the credentials endpoint for an active job (ADR-0008). Never log secrets.
- **Outbound requests**: Webhook and app URLs must go through `ssrf-guard.ts`. File paths for backup downloads and verification must go through `utils/path-validator.ts` (`safeJoin`). Never bypass either.
- **Scheduler**: `scheduler.ts` runs as a separate process from `server.ts` (ADR-0011). Backup triggers (manual and scheduled) share one execution path in `backup-jobs-service.ts`.

## Testing

- **Config**: Shared SQLite database file `data/test.db` with `vitest.globalSetup.ts`.
- **Concurrency**: `fileParallelism: false` is required due to shared SQLite database state.
- **Route tests**: Use `buildApp()` from `test-utils/build-app.ts` + `supertest`.
- **Environment**: Sourced from `vitest.config.ts` and `.env.test`.
- **Mocks**: `restoreMocks: true` is enabled. Mock modules with `vi.mock(...)` + `await import(...)` rather than require hacks.
- **Single test run**: `pnpm --filter meeatwork-backend exec vitest run <path>`.

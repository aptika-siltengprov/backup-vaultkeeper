# Backend Agent Guidelines (meeatwork-backend)

Conventions and rules for `apps/backend` (Express 5 API + background scheduler).

## Architecture

- **Entry points**: `src/server.ts` (HTTP API server), `src/scheduler.ts` (cron scheduler process, ADR-0011).
- **Two-layer pattern**: Routes (`src/routes/`) handle HTTP concerns (param parsing, status codes, middleware). Services (`src/services/`) hold pure business logic without Express types. No controller layer (ADR-0003). Handlers call services directly.
- **Database**: SQLite via `src/db.ts` only; never import `better-sqlite3` elsewhere. Migrations in `src/db-init-service.ts`.
- **Storage drivers**: `src/services/storage-drivers/` (`local-driver.ts`, `s3-driver.ts`, `sftp-driver.ts`).
- **CLI scripts**: `src/scripts/` delegate to services for migrations, seeds, and user management.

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
- **New routes**: Service in `services/`, route router in `routes/`, register router in `routes/index.ts` (mounted under `/api`).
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

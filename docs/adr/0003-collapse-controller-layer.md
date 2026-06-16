# Collapse the controller layer

The codebase had an inconsistent three-layer pipeline (routes → controllers → services). Three controllers were thin pass-throughs that called a service function and passed the result to `res.json()` — zero logic. The apps feature already skipped controllers entirely. We deleted the `controllers/` directory and established a two-layer convention: routes call services directly, wrapped in a `wrap()` utility that catches sync throws and forwards them to Express error handling via `next(error)`.

## Considered Options

- **Keep controllers** (three-layer pipeline) — rejected; controllers were empty pass-throughs adding a file and an import per endpoint with no logic, and the pattern was inconsistently applied (apps already skipped it).
- **Inline try/catch in every route** — rejected; six identical try/catch blocks in `apps-routes.ts` alone, and every future route would copy the boilerplate.
- **`express-async-errors` or an async wrapper** — rejected; all services are synchronous (better-sqlite3), so async error catching is irrelevant.

## Consequences

- `controllers/` directory deleted (3 controllers + 2 controller tests)
- `utils/wrap.ts` is the canonical error-handling seam for all route handlers
- Services remain pure functions with no Express type dependencies
- Route files own HTTP concerns (param parsing, status codes, file upload middleware)

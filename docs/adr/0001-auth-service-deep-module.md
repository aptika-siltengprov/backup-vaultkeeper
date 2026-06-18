# Auth service as a deep module

auth.ts was a thin configuration seam that re-exported Better Auth's instance and
a raw SQLite handle, letting callers bypass Better Auth with ad-hoc SQL. We refactored
it into auth-service.ts — a deep module that owns all auth operations (seed, create user,
reset password, list users, HTTP handler, session and App Key guards) and is the sole
importer of better-auth, better-sqlite3, and bcryptjs. Callers use a narrow interface;
raw SQL for password reset remains as a private implementation detail rather than leaking
across the seam.

## Considered Options

- **Thin seam** (keep auth.ts as config + re-export) — rejected; two services already
  bypassed Better Auth with raw SQL, and the db export made the seam impossible to enforce.
- **Admin plugin** (use auth.api.setUserPassword for reset) — rejected; requires admin
  session headers unavailable in CLI context, adds role model and migration for a
  single-owner tool.

## Consequences

- auth-service.ts is the only file that imports from better-auth or better-auth/*
- The business logic from the three original service files (seed, create-user, reset-password) was merged into auth-service.ts; thin CLI script wrappers remain in `scripts/` that delegate to auth-service functions
- Unit tests mock at the library boundary (better-sqlite3, better-auth, bcryptjs)

## Addendum — db.ts extraction (2026-06-18)

auth-service.ts originally exported `db` (the raw BetterSqlite3Database handle), which
three sibling services and six test files imported directly — breaking the deep-module
seam in practice. The SQLite connection lifecycle was extracted into `db.ts`, a module
whose sole job is opening and exporting the database handle. The seam boundary is now:

- `db.ts` is the sole importer of `better-sqlite3`; it owns the connection lifecycle
- `auth-service.ts` remains the sole importer of `better-auth`; it owns the auth lifecycle
- All other modules import `db` from `db.ts`, not from `auth-service.ts`

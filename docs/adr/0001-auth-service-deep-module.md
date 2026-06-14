# Auth service as a deep module

auth.ts was a thin configuration seam that re-exported Better Auth's instance and
a raw SQLite handle, letting callers bypass Better Auth with ad-hoc SQL. We refactored
it into auth-service.ts — a deep module that owns all auth operations (seed, create user,
reset password, HTTP handler) and is the sole importer of better-auth, better-sqlite3,
and bcryptjs. Callers use a narrow four-function interface; raw SQL for password reset
remains as a private implementation detail rather than leaking across the seam.

## Considered Options

- **Thin seam** (keep auth.ts as config + re-export) — rejected; two services already
  bypassed Better Auth with raw SQL, and the db export made the seam impossible to enforce.
- **Admin plugin** (use auth.api.setUserPassword for reset) — rejected; requires admin
  session headers unavailable in CLI context, adds role model and migration for a
  single-owner tool.

## Consequences

- auth-service.ts is the only file that imports from better-auth or better-auth/*
- The three service files (seed, create-user, reset-password) are deleted
- Unit tests mock at the library boundary (better-sqlite3, better-auth, bcryptjs)

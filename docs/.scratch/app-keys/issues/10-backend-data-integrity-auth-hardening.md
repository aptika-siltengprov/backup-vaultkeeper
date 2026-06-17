Status: ready-for-agent

## Parent

[App Keys PRD](../prd.md)

## What to build

Hardening pass on the backend App Keys implementation to fix transaction atomicity gaps, authentication fragility, and data integrity concerns.

**Transaction atomicity:**

- Wrap `deleteApp` in `db.transaction()` — it performs 3 separate SQL statements (delete app_tags, update app row, cascade-revoke keys). If any fails midway, the database is left inconsistent (e.g., app soft-deleted but keys not revoked).
- Wrap `createAppKey` label uniqueness check + INSERT in `db.transaction()` to close the TOCTOU race between the SELECT and INSERT.
- In `db-init-service.ts`, use `try/finally` around the `PRAGMA foreign_keys = OFF/ON` toggle during migration so foreign keys remain enabled if the transaction fails.

**Auth hardening:**

- Add `router.use(requireAuth)` directly to `appKeysRouter` so it's self-protecting even if mounted elsewhere or the parent router changes.
- In `requireAppKey` middleware, add an early `if (!token) return res.status(401)...` guard after stripping the `Bearer ` prefix to avoid hashing an empty string and doing an unnecessary DB lookup.

**Data integrity:**

- In `revokeKey`, change the UPDATE to only set `revoked_at` when currently NULL: `SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`. This preserves the original revocation timestamp for audit.
- In `deleteApp`, do NOT delete `app_tags` rows — soft-delete should leave all associations intact.

## Acceptance criteria

- [ ] `deleteApp` wrapped in `db.transaction()` with atomic 3-statement execution
- [ ] `createAppKey` label uniqueness check + INSERT wrapped in `db.transaction()`
- [ ] `db-init-service.ts` migration ensures `foreign_keys = ON` via `try/finally`
- [ ] `appKeysRouter` includes its own `router.use(requireAuth)` guard
- [ ] `requireAppKey` returns 401 early on empty Bearer token
- [ ] `revokeKey` only sets `revoked_at` if currently NULL (preserves audit trail)
- [ ] `deleteApp` no longer deletes `app_tags` rows
- [ ] All existing tests pass

## Blocked by

None - can start immediately

Status: ready-for-agent

## What to build

Build the `requireAppKey` Express middleware that authenticates incoming API requests from external Apps using Bearer token App Keys. This middleware will protect future ingest/reporting endpoints (not part of this issue).

**Middleware (add to `auth-service.ts`, per ADR-0001 deep module convention):**

The `requireAppKey` middleware performs these steps on each request:

1. Extract the Bearer token from the `Authorization` header
2. SHA-256 hash the token value
3. Look up the `app_keys` row where `key_hash` matches and `revoked_at IS NULL`
4. Look up the associated App by `app_id`, verify `status = 'active'` and `deleted_at IS NULL`
5. If all checks pass: attach `appId` to `req` (e.g., `req.appId = row.app_id`), call `next()`
6. If any check fails: return `401 Unauthorized` with a generic message `{"message": "Unauthorized"}` — no details about which specific check failed (security best practice)
7. On successful authentication: update `last_used_at` to the current ISO timestamp on the key row

Use Node's `crypto.createHash('sha256')` for hashing — the same module already used by `app-keys-service.ts`.

The middleware should be exported from `auth-service.ts` alongside the existing `requireAuth` middleware.

**Testing approach:**

Since there are no ingest endpoints yet, create a temporary test-only route protected by `requireAppKey` in the test setup. Use supertest to send requests with various Bearer tokens and verify behavior.

**Tests:**

- Valid active key: request proceeds, `req.appId` is set to the correct App ID
- Missing `Authorization` header: returns 401
- Malformed header (no `Bearer` prefix): returns 401
- Invalid key (hash doesn't match any row): returns 401
- Revoked key (`revoked_at` is set): returns 401
- Valid key but App status is `inactive`: returns 401
- Valid key but App is soft-deleted (`deleted_at` is set): returns 401
- `last_used_at` is updated on successful authentication
- Error message is generic across all failure cases (same response body)

## Acceptance criteria

- [ ] `requireAppKey` middleware exported from `auth-service.ts`
- [ ] Valid key + active App → request proceeds with `appId` attached
- [ ] Missing/malformed/invalid/revoked key → 401 with generic message
- [ ] Valid key + inactive App → 401
- [ ] Valid key + soft-deleted App → 401
- [ ] `last_used_at` updated on successful auth
- [ ] All error responses return identical body (no information leakage)
- [ ] All specified tests pass

## Blocked by

- [03-key-list-revoke-api](./03-key-list-revoke-api.md)

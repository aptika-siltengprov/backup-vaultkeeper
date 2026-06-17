Status: ready-for-agent

## What to build

Build the backend service and API endpoint for creating App Keys. This is the core key generation and storage mechanism.

**Service (`app-keys-service.ts`):**

Create a new service with functions for key generation and creation. Key generation produces a `mw_` prefix followed by 32 random bytes encoded as hex (67 characters total). Use Node's `crypto.randomBytes()` for generation. Store only the SHA-256 hash (`crypto.createHash('sha256')`) and the first 8 characters as `key_prefix`. The raw key is returned from the creation function but never persisted.

Label uniqueness is enforced among active (non-revoked) keys per App: query `SELECT id FROM app_keys WHERE app_id = ? AND label = ? AND revoked_at IS NULL`. If a match exists, throw a validation error. Revoked keys do not block label reuse.

Validate that the App exists and is not soft-deleted before creating a key.

**Route (`app-keys-routes.ts`):**

`POST /api/apps/:appId/keys` behind `requireAuth`. Accepts JSON body with `label` (required string, trimmed, 1-50 chars). Returns the raw key and metadata (id, label, key, key_prefix, created_at). This is the only endpoint that ever returns the raw key value.

Register this router in the routes index, mounted under the existing apps router or as nested routes.

**Validation:**

- Label is required, trimmed, 1-50 characters
- App must exist and not be soft-deleted (404 otherwise)
- Label must be unique among active keys for this App (400 with field error otherwise)

**Tests:**

- Key generation produces correct format (`mw_` + 64 hex chars)
- SHA-256 hashing is deterministic (same input produces same output)
- Different keys produce different hashes
- POST returns raw key and metadata on success
- POST with duplicate active label returns validation error
- POST with label from a revoked key succeeds
- POST for non-existent App returns 404
- POST for soft-deleted App returns 404
- POST without authentication returns 401
- Raw key is never stored in the database (only hash)

## Acceptance criteria

- [ ] `app-keys-service.ts` created with key generation, hashing, and creation functions
- [ ] `POST /api/apps/:appId/keys` endpoint returns raw key + metadata on success
- [ ] Label validation (required, unique among active keys per App) enforced
- [ ] App existence and non-deleted status validated before key creation
- [ ] Route registered behind `requireAuth` middleware
- [ ] Raw key value is never persisted in the database
- [ ] All specified tests pass

## Blocked by

- [01-schema-soft-delete](./01-schema-soft-delete.md)

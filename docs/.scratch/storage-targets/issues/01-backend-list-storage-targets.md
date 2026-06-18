# Backend — List storage targets

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The database schema and the list endpoint for Storage Targets. This is the foundation — all other slices depend on the schema existing.

**Database schema:** Create the `storage_targets` table with all columns (common + all three types' type-specific columns). Add the partial unique index on `name WHERE deleted_at IS NULL`. The full schema is in the PRD.

**GET /api/storage-targets:** Returns all non-deleted storage targets. Secret fields (`s3_access_key`, `s3_secret_key`, `sftp_private_key`) are **omitted entirely** from the response. All other fields returned as-is. Requires `requireAuth`.

**Service:** `listStorageTargets()` — queries non-deleted rows, strips secret fields before returning.

**Frontend types:** Add the `StorageTarget` interface and snake_case → camelCase mapping function in the backend types (shared Zod schemas or type definitions).

**Tests:**
- GET returns empty array when no targets exist
- GET returns all non-deleted targets with secrets omitted
- GET excludes soft-deleted targets
- GET returns 401 for unauthenticated requests

## Acceptance criteria

- [ ] `storage_targets` table created with all columns and constraints
- [ ] Partial unique index on name created
- [ ] `GET /api/storage-targets` returns non-deleted targets, secrets omitted
- [ ] Returns 401 for unauthenticated requests
- [ ] Backend integration tests pass

## Blocked by

None — can start immediately

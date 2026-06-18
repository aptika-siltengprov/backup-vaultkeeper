# Backend — Create local storage target

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The create endpoint, initially supporting only the `local` type. This is the simplest type (one field: `local_path`), establishing the POST infrastructure before adding S3/SFTP complexity.

**POST /api/storage-targets:** Validates and creates a new storage target. Requires `requireAuth`.

**Validation (local type only for now):**
- `name`: required, 1–100 chars, trimmed, unique among non-deleted
- `type`: required, must be `local` (S3/SFTP validation added in slice 05)
- `description`: optional, max 500 chars
- `status`: optional, defaults to `active`
- `local_path`: required when type=`local`, must be a non-empty string

**Service:** `createStorageTarget()` — validates via Zod, checks name uniqueness, inserts row, returns created target with secrets omitted (no secrets for local type, but the pattern is established).

**Zod schema:** Create schema with `superRefine` for type-conditional validation. For now, only validates `local` fields.

**Response:** Returns the created target (201 status). Secrets omitted.

**Tests:**
- POST creates a local target, returns 201
- POST with missing `local_path` returns validation error
- POST with duplicate name returns error
- POST with type=`s3` or `sftp` returns validation error (not yet supported)
- POST returns 401 for unauthenticated requests

## Acceptance criteria

- [ ] `POST /api/storage-targets` creates a local target with valid data
- [ ] Name uniqueness enforced
- [ ] `local_path` required for type=`local`
- [ ] S3/SFTP types rejected (not yet supported)
- [ ] Returns 201 with created target (secrets omitted)
- [ ] Returns 401 for unauthenticated requests
- [ ] Backend integration tests pass

## Blocked by

- [01-backend-list-storage-targets](./01-backend-list-storage-targets.md)

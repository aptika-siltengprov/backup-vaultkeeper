# Backend — SFTP password authentication

Status: implemented

## Parent

[PRD](../prd.md)

## What to build

Add `sftp_password` support to the backend: database column, types, Zod schemas, masking, queries, and service logic.

After this slice, the backend accepts, stores, masks, and returns `sftp_password` for SFTP storage targets. Validation requires at least one of `sftp_password` or `sftp_private_key` on create (previously: private key always required). On update, both remain optional — blank preserves the existing value.

### Database migration

Idempotent `ALTER TABLE storage_targets ADD COLUMN sftp_password TEXT` added to `db-init-service.ts`, guarded by a column-exists check (following the existing migration pattern in the file).

### Backend changes

- `sftp_password` added to `StorageTargetResponse` and internal row types
- `sftp_password` added to all SELECT, INSERT, and UPDATE queries for storage targets
- `maskSecret()` gains a fourth type `sftp_password` — masked as `••••••••` (same pattern as `s3_secret_key`)
- `applyTypeConditionalMasks()` masks `sftp_password` for SFTP targets, deletes it for non-SFTP targets
- Backend Zod create schema: SFTP validation changes from "sftp_private_key is required" to "at least one of sftp_private_key or sftp_password is required"
- Backend Zod update schema: both remain optional (preserve existing)

### Tests

- SFTP target created with password only (no private key) — succeeds
- SFTP target created with private key only (no password) — succeeds
- SFTP target created with neither — validation error
- `sftp_password` masked as `••••••••` in GET detail response
- `sftp_password` omitted from GET list response
- `sftp_password` preserved when blank on update
- `sftp_password` overwritten when provided on update

## Acceptance criteria

- [x] Database migration adds `sftp_password` column idempotently
- [x] SFTP target creatable with password only, private key only, or both
- [x] SFTP creation fails validation if neither password nor private key provided
- [x] `sftp_password` masked as `••••••••` in detail responses
- [x] `sftp_password` omitted from list responses
- [x] `sftp_password` preserved on blank update, overwritten on provided update
- [x] All existing tests updated and passing

## Blocked by

None - can start immediately

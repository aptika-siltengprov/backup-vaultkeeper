Status: ready-for-agent

## What to build

Add the `app_keys` table and change App deletion from hard delete to soft delete. This is the database foundation that all subsequent App Key issues depend on.

**Schema changes in the DB init service:**

Create the `app_keys` table with columns: `id` (auto-increment PK), `app_id` (FK to apps with ON DELETE CASCADE), `label` (text, not null), `key_hash` (text, unique, not null), `key_prefix` (text, not null), `last_used_at` (text, nullable), `revoked_at` (text, nullable), `created_at` (text, not null).

Add a `deleted_at` column (text, nullable) to the existing `apps` table via ALTER TABLE. The init service must handle the case where the column already exists (idempotent migration).

**App soft delete:**

Change `deleteApp` to set `deleted_at` to the current ISO timestamp instead of executing `DELETE FROM apps`. When an App is soft-deleted, all its active keys (where `revoked_at IS NULL`) must have their `revoked_at` set to the same timestamp (cascade soft-revocation).

**Query updates:**

All existing App queries (`listApps`, `getAppById`, name uniqueness check in `createApp` and `updateApp`) must add `WHERE deleted_at IS NULL` to exclude soft-deleted Apps from results. Name uniqueness applies only among non-deleted Apps — creating a new App with a previously-deleted App's name must succeed.

**Tests:**

- `app_keys` table exists with correct columns and constraints
- `deleted_at` column added to `apps` table
- `deleteApp` sets `deleted_at` instead of removing the row
- Soft-deleted Apps are excluded from `listApps` and `getAppById`
- Name uniqueness excludes soft-deleted Apps (reuse deleted name succeeds)
- Cascade revocation: all active keys get `revoked_at` when App is soft-deleted
- Existing App CRUD operations still work correctly after the query changes

## Acceptance criteria

- [ ] `app_keys` table created in DB init service with all specified columns and constraints
- [ ] `deleted_at` column added to `apps` table via idempotent ALTER TABLE
- [ ] `deleteApp` performs soft delete (sets `deleted_at`) and cascade-revokes active keys
- [ ] `listApps`, `getAppById`, and name uniqueness checks filter out soft-deleted Apps
- [ ] Creating a new App with a soft-deleted App's name succeeds
- [ ] All existing App CRUD tests still pass after query changes
- [ ] New tests cover soft delete, cascade revocation, and name reuse

## Blocked by

None - can start immediately

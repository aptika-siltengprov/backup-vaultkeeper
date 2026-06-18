# Storage Targets

Status: ready-for-agent

## Problem Statement

The operator runs a backup monitoring system where registered **Apps** (self-hosted services) push backup events, logs, and files via API. Currently, there is no way to configure *where* those backups should be stored. Before building the backup ingest feature — where Apps report backup activity — there needs to be a registry of available storage destinations. Without this registry, the system cannot direct backup data to the correct location or support strategies like multi-destination redundancy.

## Solution

A full CRUD management page for **Storage Targets** — configured storage destinations where backup data can be written. The operator can add, view, edit, and delete storage targets through a data table interface. Three target types are supported: S3-compatible storage (MinIO, AWS S3, Cloudflare R2, etc.), local filesystem (a directory on the machine running this app), and SFTP (remote file transfer over SSH). Each type has its own set of configuration fields. Secret credentials are stored in the database and masked in API responses. A connectivity test endpoint exists with a fake-success implementation for now, to be replaced with real checks when the backup ingest feature is built. This registry is the foundation on which the future backup routing and multi-destination feature will be built.

## User Stories

1. As an operator, I want to see all configured storage targets in a single table, so that I have an overview of every available backup destination
2. As an operator, I want to register a new S3-compatible storage target by providing endpoint, region, bucket, access key, and secret key, so that backups can be pushed to cloud or self-hosted S3 services
3. As an operator, I want to register a new local storage target by providing a directory path, so that backups can be written to the local filesystem
4. As an operator, I want to register a new SFTP storage target by providing host, port, username, private key, and remote path, so that backups can be pushed to a remote server over SSH
5. As an operator, I want to edit an existing storage target's configuration, so that I can update credentials or paths when they change
6. As an operator, I want to be unable to change a storage target's type after creation, so that I don't accidentally corrupt its configuration
7. As an operator, I want to delete a storage target, so that I can remove destinations I no longer use
8. As an operator, I want a confirmation dialog before deleting a storage target, so that I don't accidentally remove a destination
9. As an operator, I want to toggle a storage target's status between active and inactive, so that I can temporarily disable a destination (e.g., NAS offline for maintenance) without deleting it
10. As an operator, I want to see secret fields (access key, secret key, private key) masked in the UI and API responses, so that credentials are not exposed unnecessarily
11. As an operator, I want to leave secret fields blank when editing a target, so that the existing credential is preserved without re-entering it
12. As an operator, I want to see a type badge (S3, Local, SFTP) for each target in the table, so that I can quickly scan destination types
13. As an operator, I want to see a summary of each target's location (endpoint/bucket for S3, path for local, host:port/path for SFTP) in the table, so that I can identify targets at a glance
14. As an operator, I want to search the storage targets list by name, so that I can quickly find a specific target
15. As an operator, I want to sort the storage targets table by columns like name, type, and status, so that I can scan the data in a useful order
16. As an operator, I want the table to paginate when I have many targets, so that the interface stays responsive
17. As an operator, I want to see a loading skeleton while the storage targets list is fetching, so that I know the page is working
18. As an operator, I want to see an empty state when no storage targets are configured, so that I understand there's nothing to display yet
19. As an operator, I want to see an error state when the list fails to load, so that I know something went wrong
20. As an operator, I want the form to validate my inputs before submission, so that I catch errors early (required fields, valid formats)
21. As an operator, I want to see a clear error message if I try to create a target with a name that already exists, so that I know to pick a unique name
22. As an operator, I want the table to refresh automatically after I create, edit, or delete a target, so that I always see the current state
23. As an operator, I want the "Add Target" button to be prominently placed in the page header, so that adding a target is the obvious first action
24. As an operator, I want row actions (Edit, Delete, Test Connection) accessible from a dropdown menu on each row, so that I can manage individual targets without leaving the list
25. As an operator, I want the same form to work for both creating and editing a target, so that the experience is consistent
26. As an operator, I want the edit form to be pre-filled with the target's current data (with secrets masked), so that I only need to change what's different
27. As an operator, I want to click "Test Connection" on a storage target and see a success/failure result, so that I can verify a target is reachable before relying on it
28. As an operator, I want the "Storage Targets" menu item in the sidebar, so that the destination overview is one click away

## Implementation Decisions

### Domain Model: Storage Target

A **Storage Target** is a configured storage destination where backup data can be written. Each target has a type (S3, local, or SFTP), its own set of type-specific configuration fields, and a status that can be toggled between active and inactive. Targets are configured by the operator through the management UI and will eventually be assigned to Apps for backup routing.

This term will be added to `CONTEXT.md`.

### Target Types

Three types are supported, modeled as a `type` enum:

| Type | Covers |
|---|---|
| `s3` | AWS S3, MinIO, Cloudflare R2, Backblaze B2, Wasabi, DigitalOcean Spaces, and any S3-compatible API |
| `local` | Any directory accessible by the application process (including mounted NAS shares via SMB/NFS) |
| `sftp` | Any remote server reachable via SSH File Transfer Protocol |

The `type` field is **immutable** — set at creation, cannot be changed via update. If an operator needs a different type, they create a new target and delete the old one.

### Storage Target Fields

**Common fields (all types):**

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `name` | TEXT | NOT NULL, unique among non-deleted (partial index: `WHERE deleted_at IS NULL`) |
| `type` | TEXT | NOT NULL, enum: `s3` / `local` / `sftp` |
| `status` | TEXT | NOT NULL, DEFAULT `active`, enum: `active` / `inactive` |
| `description` | TEXT | nullable, max 500 chars |
| `created_at` | TEXT | NOT NULL, ISO timestamp |
| `updated_at` | TEXT | NOT NULL, ISO timestamp |
| `deleted_at` | TEXT | nullable |

**S3-specific fields (required when type=`s3`, nullable otherwise):**

| Column | Type | Constraints |
|---|---|---|
| `s3_endpoint` | TEXT | NOT NULL when type=`s3` (e.g., `https://s3.amazonaws.com` or `https://minio.local:9000`) |
| `s3_region` | TEXT | nullable (some S3-compatible services don't require it) |
| `s3_bucket` | TEXT | NOT NULL when type=`s3` |
| `s3_access_key` | TEXT | NOT NULL when type=`s3` (secret — masked in responses) |
| `s3_secret_key` | TEXT | NOT NULL when type=`s3` (secret — masked in responses) |
| `s3_path` | TEXT | nullable (prefix/path within the bucket, e.g., `backups/gitea`) |

**Local-specific fields (required when type=`local`, nullable otherwise):**

| Column | Type | Constraints |
|---|---|---|
| `local_path` | TEXT | NOT NULL when type=`local` (absolute directory path, e.g., `/mnt/backups`) |

**SFTP-specific fields (required when type=`sftp`, nullable otherwise):**

| Column | Type | Constraints |
|---|---|---|
| `sftp_host` | TEXT | NOT NULL when type=`sftp` (e.g., `backup.example.com`) |
| `sftp_port` | INTEGER | NOT NULL when type=`sftp`, DEFAULT 22 |
| `sftp_username` | TEXT | NOT NULL when type=`sftp` |
| `sftp_private_key` | TEXT | NOT NULL when type=`sftp` (secret — masked in responses; full PEM content pasted into a textarea) |
| `sftp_path` | TEXT | NOT NULL when type=`sftp` (remote directory path) |

### Secret Handling

Secret fields (`s3_access_key`, `s3_secret_key`, `sftp_private_key`) are stored **plaintext** in the database. The security boundary is the SQLite database file itself, protected by filesystem permissions on the operator's machine.

**API response behavior for secrets:**

| Action | Secret field behavior |
|---|---|
| `GET /storage-targets` (list) | Secrets **omitted entirely** from the response |
| `GET /storage-targets/:id` (detail) | Secrets **masked** — e.g., `s3_access_key` → `"AKIA***...XYZ"` (last 4 chars visible), `s3_secret_key` → `"••••••••"`, `sftp_private_key` → `"-----BEGIN OPENSSH PRIVATE KEY-----..."` (first line + truncation indicator) |
| `PUT /storage-targets/:id` (update) | If a secret field is **omitted or empty** in the request body → keep existing value. If **provided** → overwrite with new value. |

### Database Schema

One new table `storage_targets` with all columns above. No join tables (tags are not supported on storage targets). No foreign keys (the App ↔ Target assignment join table is a future feature).

```sql
CREATE TABLE IF NOT EXISTS storage_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('s3', 'local', 'sftp')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  s3_endpoint TEXT,
  s3_region TEXT,
  s3_bucket TEXT,
  s3_access_key TEXT,
  s3_secret_key TEXT,
  s3_path TEXT,
  local_path TEXT,
  sftp_host TEXT,
  sftp_port INTEGER,
  sftp_username TEXT,
  sftp_private_key TEXT,
  sftp_path TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_targets_name_active
  ON storage_targets(name) WHERE deleted_at IS NULL;
```

### Soft Delete

Mirrors the App soft-delete pattern:

- `deleteStorageTarget` sets `deleted_at` and `status = 'inactive'`
- Soft-deleted targets are excluded from all listings (`WHERE deleted_at IS NULL`)
- Single fetch returns 404 for soft-deleted targets
- Name uniqueness applies only among non-deleted targets — a deleted target's name can be reused
- **Secrets are preserved** on soft-delete (unlike App logos which are cleared). If a target is restored in the future, its credentials should still work.
- No restore/undelete feature currently — soft-delete is for safety, not archive management

### API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/storage-targets` | List all storage targets (secrets omitted) |
| `POST` | `/api/storage-targets` | Create a storage target |
| `GET` | `/api/storage-targets/:id` | Get single storage target (secrets masked) |
| `PUT` | `/api/storage-targets/:id` | Update a storage target (blank secrets = keep current) |
| `DELETE` | `/api/storage-targets/:id` | Soft-delete a storage target |
| `POST` | `/api/storage-targets/:id/test` | Test connectivity (fake success for now) |

All endpoints require authentication (existing `requireAuth` middleware).

### Test Connection Endpoint

`POST /api/storage-targets/:id/test` returns a fake success response for now:

```json
{
  "success": true,
  "message": "Connection successful"
}
```

This establishes the API contract and UI pattern. Real connectivity checks (S3 `HeadBucket`, filesystem write test, SSH connection attempt) will be implemented when the backup ingest feature is built.

### Backend Architecture

Follows the existing two-layer convention (routes → services, per ADR-0003):

- **`storage-targets-service.ts`** — New service handling all CRUD: creation, listing, fetching, updating, deletion, secret masking, validation. Pure business logic, no HTTP concerns.
- **`storage-targets-routes.ts`** — New router mounting all six endpoints under `/api/storage-targets`. Uses `requireAuth` middleware.
- **`storage-targets-schemas.ts`** — Zod schemas for create/update validation with type-conditional required fields. Shared between client and server.

The router is registered in `routes/index.ts` alongside the existing routers.

### Frontend Architecture

**List page** at `/storage-targets` follows the existing DataTable pattern: TanStack Router file-based route with deferred data loading, `DataTable` component with search/sort/pagination, loading skeleton, empty state, and error state. Column definitions are collocated in a `-components/` directory.

**Columns:**

| Column | Content |
|---|---|
| Name | Target name (text) |
| Type | Badge: `S3` / `Local` / `SFTP` |
| Status | Badge: `Active` / `Inactive` |
| Location | Summary: `endpoint/bucket` for S3, path for local, `host:port/path` for SFTP |
| Description | Free text (truncated) |
| Actions | Dropdown: Edit, Delete, Test Connection |

**Create/Edit modal** uses TanStack Form with the Zod adapter:

- Type selector (radio or select) shown first — disabled on edit (type is immutable)
- Common fields: name, description, status toggle
- Conditional field groups based on selected type:
  - S3: endpoint, region, bucket, access key, secret key, path
  - Local: path
  - SFTP: host, port, username, private key (textarea), path
- Secret fields show masked values as placeholders on edit; blank = keep current
- "Test Connection" button calls the test endpoint, shows success/failure toast
- Save / Cancel

**Sidebar:** Add "Storage Targets" nav item with an appropriate icon (e.g., `RiHardDrive2Line` or `RiDatabaseLine`), as a peer to Apps, App Keys, and Manage User.

### Data Refresh After Mutations

After successful create, update, delete, or test operations, `router.invalidate()` re-runs the route loader to fetch fresh data. The table updates. The modal closes on success.

### Validation Strategy

Zod schemas with type-conditional validation:

- **Create schema:** `name` required (1–100 chars, trimmed), `type` required (enum), `description` optional (max 500), `status` optional (default `active`). Type-specific fields required based on `type` value (using Zod `refine` or `superRefine`).
- **Update schema:** All fields optional. `type` cannot be changed (rejected if different from current). Secret fields: blank/omitted = keep current.
- **Name uniqueness:** Enforced server-side only (requires DB query).

### New Dependencies

No new backend dependencies required.

Frontend may need a textarea component from shadcn/ui for the SFTP private key input (if not already present).

## Testing Decisions

### What Makes a Good Test

Tests should verify external behavior — what the user sees and what the API returns — not internal implementation details. Route tests verify rendered output and user interactions. API tests verify HTTP status codes, response shapes, and database side effects. Service tests verify business logic through function inputs and outputs.

### Backend Route Integration Tests

**Seam:** Supertest against the full Express app with the real test SQLite database, authenticated via session cookies. This is the highest backend seam and catches schema issues, middleware ordering, auth guards, and secret handling all at once.

**Prior art:** `routes/apps-routes.test.ts`

**Coverage:**
- Create S3 target: all fields stored, returns target with secrets omitted
- Create local target: all fields stored, returns target
- Create SFTP target: all fields stored, returns target
- Create with missing required fields for type: returns validation error
- Create with duplicate name: returns clear error
- List targets: returns all non-deleted targets, secrets omitted
- Get target by ID: returns target with secrets masked
- Get soft-deleted target: returns 404
- Update target: updates non-secret fields, preserves secrets when blank, overwrites secrets when provided
- Update type field: rejected (immutable)
- Delete target: sets deleted_at and status=inactive, secrets preserved
- Delete non-existent target: returns 404
- Test connection: returns fake success
- Unauthenticated requests: return 401/403

### Backend Service Unit Tests

**Seam:** Pure function testing against the real test SQLite database.

**Prior art:** `services/apps-service.test.ts`

**Coverage:**
- Secret masking produces correct masked values for each secret type
- Name uniqueness enforced among non-deleted targets
- Type-conditional validation: S3 fields required for type=s3, etc.
- Soft-delete preserves secrets
- Update with blank secret preserves existing value
- Update with new secret overwrites existing value

### Frontend Route Tests

**Seam:** Full route rendering with mocked fetch, router setup, and auth session mock.

**Prior art:** `routes/_auth/apps/-index.test.tsx`

**Coverage:**
- Loading skeleton renders while fetching
- Empty state when no targets exist
- Error state on fetch failure
- DataTable renders with type badges, status badges, and location summaries
- Search filters by name
- "Add Target" button opens modal
- Type selector shows correct conditional fields
- Edit action opens pre-filled modal with masked secrets
- Delete action shows confirmation dialog
- Test Connection action calls test endpoint and shows result
- Type selector is disabled on edit

## Development Path

The implementation is broken into 12 vertical slices, each split into backend + frontend:

```
Backend chain:                     Frontend chain:
01-list                            02-list+sidebar ← 01
 ├── 03-create-local               ├── 04-create-local ← 02, 03
 │    └── 05-create-s3-sftp        │    └── 06-create-s3-sftp ← 04, 05
 │         └── 07-edit             │         └── 08-edit ← 06, 07
 ├── 09-delete                     ├── 10-delete ← 02, 09
 └── 11-test                       └── 12-test ← 02, 11
```

| Step | Issue | Type | Blocked by | Complexity |
|---|---|---|---|---|
| 01 | [Backend — List storage targets](./issues/01-backend-list-storage-targets.md) | AFK | None | Medium |
| 02 | [Frontend — List page + sidebar](./issues/02-frontend-list-page-and-sidebar.md) | AFK | 01 | Low |
| 03 | [Backend — Create local target](./issues/03-backend-create-local-target.md) | AFK | 01 | Low |
| 04 | [Frontend — Create local target](./issues/04-frontend-create-local-target.md) | AFK | 02, 03 | Low |
| 05 | [Backend — Create S3/SFTP + secret masking](./issues/05-backend-create-s3-sftp-and-secret-masking.md) | AFK | 03 | Medium |
| 06 | [Frontend — Create S3/SFTP + conditional fields](./issues/06-frontend-create-s3-sftp-conditional-fields.md) | AFK | 04, 05 | **High** |
| 07 | [Backend — Edit target + secret preservation](./issues/07-backend-edit-target.md) | AFK | 05 | Medium |
| 08 | [Frontend — Edit target modal](./issues/08-frontend-edit-target.md) | AFK | 06, 07 | Medium |
| 09 | [Backend — Delete target + soft-delete](./issues/09-backend-delete-target.md) | AFK | 01 | Low |
| 10 | [Frontend — Delete confirmation](./issues/10-frontend-delete-confirmation.md) | AFK | 02, 09 | Low |
| 11 | [Backend — Test connection endpoint](./issues/11-backend-test-connection.md) | AFK | 01 | Trivial |
| 12 | [Frontend — Test connection action](./issues/12-frontend-test-connection.md) | AFK | 02, 11 | Trivial |

**Parallelism:**
- 03, 09, 11 can all start after 01 is done (parallel backend work)
- 04, 10, 12 can all start after 02 is done (parallel frontend work)
- The create chain (03→05→07) is sequential on the backend side
- The create chain (04→06→08) is sequential on the frontend side
- Delete (09/10) and Test (11/12) are fully independent of the create chain

**Critical path:** 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 (the create + edit chain)

## Out of Scope

- **App ↔ Target assignment** — Linking storage targets to specific Apps (many-to-many). This is the reason Storage Targets exist, but it's a separate feature to be designed and built later.
- **Real connectivity testing** — The test endpoint returns fake success. Real checks (S3 HeadBucket, filesystem write, SSH connect) will be implemented when backup ingest is built.
- **Backup ingest** — The actual backup event, log, and file upload endpoints. Storage Targets define where data goes; ingest defines how it gets there.
- **Encryption at rest for secrets** — Secrets are stored plaintext. The SQLite file is the security boundary.
- **Tags on Storage Targets** — No tagging. Search by name and filter by type/status cover discovery for the expected volume of targets (2–10 per operator).
- **Bulk operations** — No bulk create, edit, or delete. One target at a time.
- **Import/export** — No CSV/JSON import or export of targets.
- **Restore/undelete** — Soft-deleted targets cannot be restored. Create a new one.
- **Target-level backup history** — No record of which backups went to which targets. That belongs to the future ingest feature.

## Further Notes

- The `storage_targets` table uses a single-table design with type-specific columns rather than a JSON blob or separate tables per type. This is simpler to query, validate, and type-check. If a fourth type is added later (e.g., WebDAV), new columns can be added via migration.
- S3-compatible services (MinIO, Cloudflare R2, Backblaze B2, Wasabi, DigitalOcean Spaces) are all covered by the `s3` type. The S3-compatible API is the de facto standard for object storage.
- Local storage targets can point to mounted NAS shares (SMB/NFS) — the operator mounts the share at the OS level, and the app writes to the path. No separate SMB/CIFS type is needed.
- SFTP private keys are stored as full PEM content (pasted into a textarea), not as file paths. This makes the target self-contained in the database.
- The existing Apps PRD and App Keys PRD both explicitly deferred external storage and ingest features. This PRD addresses the storage destination registry as the next step.

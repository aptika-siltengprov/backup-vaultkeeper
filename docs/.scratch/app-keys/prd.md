# App Keys

Status: ready-for-agent

## Problem Statement

The operator runs a backup monitoring system where registered **Apps** (self-hosted services) push backup events, logs, and files via API. Currently, all API endpoints are protected by session-based authentication designed for human users (Better Auth cookies). There is no mechanism for a machine — an App running autonomously on another server — to authenticate its API requests. Without App Keys, external services cannot securely report backup data to this system.

## Solution

A complete **App Key** management system that allows the operator to issue secret credentials to registered Apps, which those Apps then use to authenticate their API requests via standard Bearer tokens. Keys are generated once, shown to the operator exactly once (the raw value is never stored), and can be revoked individually or en masse when an App is deactivated or deleted. The operator can manage keys from three entry points: an App's detail page, a row action in the Apps list, or a global "App Keys" overview page in the sidebar.

## User Stories

1. As an operator, I want to create an App Key for a registered App, so that the App can authenticate its API requests to push backup data
2. As an operator, I want to provide a label when creating a key (e.g., "production", "staging"), so that I can identify which deployment each key belongs to
3. As an operator, I want the raw key value to be shown to me exactly once at creation time, so that I understand the security model and copy it immediately
4. As an operator, I want a "copy to clipboard" button when the raw key is displayed, so that I can transfer it to the external service without manual selection
5. As an operator, I want a clear warning that the key won't be visible again after I dismiss the creation dialog, so that I don't accidentally lose it
6. As an operator, I want to see all active keys for a specific App in a table, so that I know how many credentials are live and where they're deployed
7. As an operator, I want to see each key's label, prefix (first 8 characters), creation date, and last used date in the key list, so that I can distinguish keys and assess their activity
8. As an operator, I want to revoke an individual key, so that I can decommission a specific credential without affecting the App's other keys
9. As an operator, I want a confirmation dialog before revoking a key, so that I don't accidentally cut off a live service
10. As an operator, I want to create multiple keys for the same App, so that I can rotate keys with zero downtime (create new → deploy → revoke old)
11. As an operator, I want labels to be unique among active keys per App, so that I can't accidentally create two keys with the same identifier
12. As an operator, I want to reuse a label from a previously revoked key, so that label names remain available after key rotation
13. As an operator, I want to see all keys across all Apps on a global "App Keys" page, so that I have a single audit view of every credential in the system
14. As an operator, I want the global keys page to show which App each key belongs to, so that I can understand the full credential landscape
15. As an operator, I want to revoke keys directly from the global keys page, so that I can quickly respond to a compromised key without navigating to the App detail
16. As an operator, I want to navigate to the App detail page by clicking an App name on the global keys page, so that I can drill into a specific App's context
17. As an operator, I want to access key management from the App list via a "Manage Keys" row action, so that I can jump directly to managing keys for a specific App
18. As an operator, I want the App detail page to display App information and a keys management table, so that I have a single destination for everything about an App
19. As an operator, I want to set an App to inactive and have all its keys immediately stop authenticating, so that I can kill-switch an App without revoking keys individually
20. As an operator, I want to reactivate an App and have all its non-revoked keys start working again, so that pausing and resuming an App is a single toggle
21. As an operator, I want to soft-delete an App (preserving its record and key history for audit), so that I maintain a complete trail of what existed and what credentials were issued
22. As an operator, I want all of an App's active keys to be automatically revoked when the App is deleted, so that no orphaned credentials remain functional
23. As an operator, I want to see when a key was last used, so that I can identify stale keys that should be cleaned up
24. As an operator, I want the "Manage Keys" row action in the Apps list to navigate to the App detail page's keys section, so that key management is centralized in one place
25. As an operator, I want to be unable to create keys for a deleted App, so that the system prevents orphaned credentials
26. As an operator, I want to be unable to create keys for a non-existent App, so that the API validates ownership before issuing credentials
27. As an operator, I want the global keys page to not allow key creation (only viewing and revoking), so that key creation always happens in the context of a specific App
28. As an operator, I want the sidebar "App Keys" menu item to point to the global keys page, so that the credential overview is one click away
29. As an operator, I want to see a loading skeleton on the keys table while fetching, so that I know the page is working
30. As an operator, I want to see an empty state when an App has no keys, so that I understand I need to create one
31. As an operator, I want to see an error state when key operations fail, so that I know something went wrong and can retry
32. As an external App, I want to authenticate API requests using `Authorization: Bearer <key>`, so that I can push backup data using a standard, widely-supported authentication pattern

## Implementation Decisions

### Domain Model: App Key

An **App Key** is a secret token issued to an App, used to authenticate that App's API requests to the monitoring system. Each key has a human-readable label, is bound to exactly one App, and can be individually revoked. The raw key value is shown once at creation and is never stored — only its SHA-256 hash is persisted.

This term will be added to `CONTEXT.md`.

### Key Format

Keys are random strings with a recognizable prefix:

- **Prefix**: `mw_` (for "mee-at-work")
- **Randomness**: 32 bytes of cryptographically secure random data
- **Encoding**: hex (producing a 64-character string after the prefix)
- **Full example**: `mw_7f3a9b2c4d8e1f6a0b5c3d7e9f2a4b6c8d0e1f3a5b7c9d1e3f5a7b9c1d3e5f`

The prefix makes keys instantly recognizable in logs, config files, and public repos. The prefix may be changed in the future without affecting the underlying design.

### Key Storage

Only the SHA-256 hash of the raw key is stored in the database. The raw value is returned in the creation API response and never persisted. This follows the same principle as password hashing but uses SHA-256 instead of bcrypt because:

- Keys have 256 bits of entropy — far more than any human password
- SHA-256 is fast enough for per-request lookup (bcrypt would add ~100ms per API call)
- This is the standard approach used by GitHub, Vercel, and similar platforms

### Database Schema Changes

**New `app_keys` table:**

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | |
| `app_id` | INTEGER | NOT NULL, FK → apps(id) ON DELETE CASCADE | Safety net for hard-delete scenarios |
| `label` | TEXT | NOT NULL | Unique among non-revoked keys per App |
| `key_hash` | TEXT | UNIQUE NOT NULL | SHA-256 of raw key |
| `key_prefix` | TEXT | NOT NULL | First 8 chars for display (e.g., `mw_7f3a`) |
| `last_used_at` | TEXT | nullable | NULL = never used, ISO timestamp otherwise |
| `revoked_at` | TEXT | nullable | NULL = active, ISO timestamp = revoked |
| `created_at` | TEXT | NOT NULL | ISO timestamp |

**Modified `apps` table — add soft delete:**

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `deleted_at` | TEXT | nullable | NULL = alive, ISO timestamp = soft-deleted |

All existing App queries (`listApps`, `getAppById`, name uniqueness) must add `WHERE deleted_at IS NULL` to exclude soft-deleted Apps.

### App Soft Delete

App deletion changes from hard delete to soft delete:

- `deleteApp` sets `deleted_at` instead of `DELETE FROM apps`
- All of the App's active keys get `revoked_at` set (cascade soft-revocation)
- Soft-deleted Apps are invisible to all queries (filtered by `deleted_at IS NULL`)
- Name uniqueness applies only among non-deleted Apps — a deleted App's name can be reused
- No restore/undelete feature — soft delete is purely for audit trail preservation
- The `ON DELETE CASCADE` foreign key on `app_keys` remains as a safety net for hard-delete scenarios (e.g., cleanup scripts)

### App Key Authentication

A new `requireAppKey` Express middleware is added to `auth-service.ts` (extending the existing deep module per ADR-0001):

1. Read `Authorization` header, extract Bearer token
2. SHA-256 hash the token
3. Look up `app_keys` row by `key_hash` where `revoked_at IS NULL`
4. Look up the associated App, verify `status = 'active'` and `deleted_at IS NULL`
5. If all checks pass: attach `appId` to the request object, call `next()`
6. If any check fails: return `401 Unauthorized` with a generic error message (no details about which check failed)
7. On successful authentication: update `last_used_at` to current timestamp

This middleware protects the future ingest/reporting endpoints. It does NOT protect the management API (`/api/apps`, `/api/users`).

### Key Management API Endpoints

**App-specific (nested, behind `requireAuth` — human session):**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/apps/:appId/keys` | List keys for an App (no raw values, shows hashes + metadata) |
| `POST` | `/api/apps/:appId/keys` | Create a key (accepts `label` in body, returns raw key once) |
| `DELETE` | `/api/apps/:appId/keys/:keyId` | Revoke a key (sets `revoked_at`) |

**Global (behind `requireAuth` — human session):**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/app-keys` | List all keys across all Apps (with App name joined, no raw values) |

**Ingest (behind `requireAppKey` — Bearer token, to be designed later):**

Future endpoints for backup event/log/file ingestion. Not part of this feature.

### Create Key Response Shape

The `POST` creation endpoint is the only endpoint that returns the raw key value:

```json
{
  "id": 1,
  "label": "production",
  "key": "mw_7f3a9b2c...",
  "key_prefix": "mw_7f3a",
  "created_at": "2025-01-15T10:30:00.000Z"
}
```

All other key-listing endpoints return metadata only:

```json
{
  "id": 1,
  "label": "production",
  "key_prefix": "mw_7f3a",
  "last_used_at": "2025-01-15T12:00:00.000Z",
  "revoked_at": null,
  "created_at": "2025-01-15T10:30:00.000Z"
}
```

### Backend Architecture

Follows the existing two-layer convention (routes → services, per ADR-0003):

- **`app-keys-service.ts`** — New service handling all key CRUD: generation, hashing, listing, creation, revocation. Pure business logic, no HTTP concerns.
- **`app-keys-routes.ts`** — New router mounting nested key endpoints under `/api/apps/:appId/keys` plus global `/api/app-keys`. Uses `requireAuth` middleware.
- **`auth-service.ts`** — Extended with `requireAppKey` middleware (key hash lookup, App status check, `last_used_at` update). This follows the deep module convention from ADR-0001: all authentication lives in one place.

Key generation uses Node's `crypto.randomBytes()` and `crypto.createHash()` from the standard library. No new dependencies needed.

### Inactive App as Kill Switch

Setting an App's status to `inactive` causes all its keys to stop authenticating immediately. The `requireAppKey` middleware checks both the key validity AND the App's `status` field. This provides a one-click kill switch without needing to revoke individual keys.

Reactivating the App (setting status back to `active`) restores all non-revoked keys. No key state changes occur during deactivation/reactivation — only the App's `status` field toggles.

### Frontend: App Detail Page

New route at `/apps/:id` using TanStack Router file-based routing (`routes/_auth/apps/$appId.tsx` or equivalent). The page contains:

- **App information section**: displays the App's name, URL, description, status, tags, and logo
- **Keys management table**: DataTable showing all keys for this App with columns for label, prefix, status (active/revoked), last used, created, and a revoke action

Route loader fetches both the App data and its keys. The page provides a "Create Key" button above the keys table.

### Frontend: Create Key Dialog

A modal dialog triggered from the App detail page's "Create Key" button:

1. User enters a label and submits
2. Backend creates the key and returns the raw value
3. Dialog transitions to a "show once" view: displays the raw key in a copyable field with a "Copy" button and a warning message
4. User copies the key and dismisses the dialog
5. The raw key is gone — subsequent list fetches show only the prefix

The dialog has two states: "input" (label form) and "reveal" (show the raw key). The reveal state cannot be re-entered after dismissal.

### Frontend: App List Row Action

Add a "Manage Keys" item to the existing row action dropdown in the Apps list (alongside Edit and Delete). This action navigates to the App detail page at `/apps/:id`.

### Frontend: Global App Keys Page

New route accessible from the sidebar "App Keys" menu item (currently a placeholder pointing to `/about`). This page contains:

- A single DataTable showing all keys across all Apps
- Columns: App name, label, prefix, status, last used, created, revoke action
- Searchable by App name and key label
- "Revoke" action available for active keys
- No "Create Key" button — creation only happens from the App detail page (where the App context is clear)

Route loader fetches all keys via `GET /api/app-keys`.

### Sidebar Update

The existing "Api Keys" sidebar entry (currently pointing to `/about`) will be updated to point to the new global App Keys page.

### Data Refresh After Mutations

Follows the existing pattern: after create or revoke operations, `router.invalidate()` re-runs the route loader to fetch fresh data.

## Testing Decisions

### What Makes a Good Test

Tests verify external behavior — what the API returns and what the user sees — not internal implementation details. Route tests use supertest against the full Express app. Service tests verify business logic through function inputs and outputs. Frontend tests render components and assert on visible output and user interactions.

### Backend Route Integration Tests

**Seam:** Supertest against the full Express app with the real test SQLite database, authenticated via session cookies (for management endpoints) and Bearer tokens (for the `requireAppKey` middleware, once ingest endpoints exist).

**Prior art:** `routes/apps-routes.test.ts`, `routes/users-routes.test.ts`

**Coverage:**
- Create key: returns raw key and metadata, label is stored, hash is stored (raw key is not)
- Create key with duplicate label: returns validation error
- Create key for non-existent App: returns 404
- List keys for an App: returns metadata only (no raw key values), includes both active and revoked keys
- Revoke key: sets `revoked_at`, subsequent auth attempts with that key fail
- Revoke non-existent key: returns 404
- List all keys (global endpoint): returns keys joined with App names
- Unauthenticated requests: return 401
- App soft delete cascades: all active keys become revoked
- Name reuse after soft delete: creating a new App with a deleted App's name succeeds

### Backend Service Unit Tests

**Seam:** Pure function testing against the real test SQLite database.

**Prior art:** `services/apps-service.test.ts`

**Coverage:**
- Key generation produces correct format (prefix + random hex of expected length)
- SHA-256 hashing is deterministic (same input → same output)
- Different keys produce different hashes
- Label uniqueness enforced among active keys (revoked keys don't block)
- `last_used_at` update on authentication
- Cascade revocation when App is soft-deleted

### Backend Auth Middleware Tests

**Seam:** Supertest against a test route protected by `requireAppKey`.

**Prior art:** No direct prior art — this is a new middleware. Follow the supertest pattern from route tests.

**Coverage:**
- Valid key: request proceeds, `appId` attached to request
- Missing Bearer token: returns 401
- Invalid key (wrong hash): returns 401
- Revoked key: returns 401
- Valid key but App is inactive: returns 401
- Valid key but App is soft-deleted: returns 401
- `last_used_at` is updated on successful authentication
- Generic error message (no details about which check failed)

### Frontend Route Tests

**Seam:** Full route rendering with mocked fetch, router setup, and auth session mock.

**Prior art:** `routes/_auth/apps/-index.test.tsx`

**App Detail page coverage:**
- App information displays correctly
- Keys table renders with correct columns
- Loading skeleton while fetching
- Empty state when App has no keys
- "Create Key" button opens the create dialog
- Revoke action shows confirmation dialog
- Revoke succeeds and table refreshes

**Create Key dialog coverage:**
- Label input validates (required, non-empty)
- Submit creates key and transitions to reveal state
- Raw key is displayed with copy button
- Warning message is visible
- Dismissing dialog clears the raw key from state

**Global App Keys page coverage:**
- Table renders all keys across all Apps
- App name column displays correctly
- Search filters by App name and label
- Revoke action works from the global page
- No "Create Key" button present

## Out of Scope

- **Ingest/reporting endpoints** — The actual backup event, log, and file upload endpoints that Apps will call with their keys. These are the reason App Keys exist, but they are a separate feature to be designed and built later. This PRD only covers key management and the authentication middleware that will protect those future endpoints.
- **Key scopes/permissions** — All keys for an App grant the same access (whatever the future ingest endpoints allow). Per-key scopes (e.g., "this key can push events but not upload files") are deferred.
- **Key expiration** — Keys do not expire automatically. They live until manually revoked. Expiration can be added later if the threat model changes.
- **App restore/undelete** — Soft-deleted Apps cannot be restored. Soft delete is purely for audit trail.
- **Key re-enablement** — Once a key is revoked, it cannot be un-revoked. Create a new key instead.
- **Audit log** — No separate audit log table tracking who created/revoked keys and when. The `created_at` and `revoked_at` timestamps on the key row are the audit record.
- **Rate limiting per key** — The existing global rate limiter applies. Per-key rate limits are deferred.
- **Bulk key operations** — No bulk create or bulk revoke. One key at a time.
- **Key import/export** — No way to import existing keys or export key metadata.

## Further Notes

- The existing Apps PRD (`docs/.scratch/apps/prd.md`) explicitly listed "API key generation and authentication for apps" and "App detail page" as out of scope, deferring them to a later feature. This PRD addresses both.
- The existing Apps PRD stated "Delete is a hard delete" and noted "soft delete can be added when backup records are introduced." This PRD introduces soft delete for Apps as a prerequisite for key audit trails. The existing hard-delete behavior for App tags (join table cleanup) is unaffected.
- The `requireAppKey` middleware and `requireAuth` middleware serve different route groups. No route currently needs to accept both authentication methods. If that need arises later, a composite middleware can be built.
- Node's built-in `crypto` module handles both random generation (`randomBytes`) and hashing (`createHash`). No new npm dependencies are required for this feature.
- The `AGENTS.md` architecture section references a `controllers/` directory, but per ADR-0003, the controller layer was collapsed. Routes call services directly, wrapped in the `wrap()` utility. This feature follows the same convention.
- The `deleted_at` column on `apps` should be added via `ALTER TABLE` in `db-init-service.ts`, alongside the new `app_keys` table creation. The init service runs at startup and uses `IF NOT EXISTS` patterns, making it safe for existing databases.
- The label uniqueness constraint (unique among active keys per App) cannot be enforced purely by a database unique index (since revoked keys should not block). It must be enforced in the service layer with a query like `SELECT id FROM app_keys WHERE app_id = ? AND label = ? AND revoked_at IS NULL`.

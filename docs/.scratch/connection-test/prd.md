# Connection Test

Status: ready-for-agent

## Problem Statement

The operator can create Storage Targets (S3, Local, SFTP) through the management UI, but has no way to verify whether a target is actually reachable before relying on it. The existing `POST /api/storage-targets/:id/test` endpoint is a stub that always returns `{ success: true, message: 'Connection successful' }` — it only checks that the target exists in the database. An operator could save a misconfigured target (wrong endpoint, bad credentials, unreachable host) and not discover the problem until a backup fails. Additionally, the SFTP target type only supports private key authentication, but many real-world SFTP servers (NAS appliances, shared hosting, backup services) use password authentication. There is also no local development infrastructure for testing against real S3 or SFTP services.

## Solution

Replace the stub connection test with real read-only connectivity checks for all three Storage Target types. Add SFTP password authentication support across the full stack. Set up Docker Compose infrastructure (RustFS for S3-compatible storage, atmoz/sftp for SFTP) so the operator can test end-to-end locally. The test is operator-initiated (manual button press only) and performs minimal, non-destructive checks — it answers "can I reach this destination with these credentials?" without writing or modifying anything at the destination.

## User Stories

1. As an operator, I want to click "Test Connection" on an S3 storage target and see whether the bucket is reachable with my credentials, so that I can verify my S3 configuration before relying on it
2. As an operator, I want to click "Test Connection" on a local storage target and see whether the directory exists and is writable, so that I can verify the path is correct
3. As an operator, I want to click "Test Connection" on an SFTP storage target and see whether the host is reachable and my credentials authenticate, so that I can verify my SFTP configuration
4. As an operator, I want to see a specific, human-readable error message when a connection test fails (e.g., "authentication failed", "connection refused", "bucket does not exist"), so that I can diagnose what's wrong
5. As an operator, I want to see a success message that confirms what was verified (e.g., "Connected to S3 bucket 'backups'"), so that I know the test actually checked something meaningful
6. As an operator, I want the connection test to fail fast with a timeout if the remote service is unreachable, so that I'm not stuck waiting indefinitely
7. As an operator, I want to create an SFTP storage target using a password instead of a private key, so that I can connect to SFTP servers that use password authentication
8. As an operator, I want to create an SFTP storage target using either a password or a private key (at least one required), so that I can use whichever authentication method my SFTP server supports
9. As an operator, I want the SFTP password field to be masked in API responses (like other secrets), so that my password is not exposed
10. As an operator, I want to leave the SFTP password blank when editing a target to preserve the existing value, matching the behavior of other secret fields
11. As an operator, I want to run `docker compose up` and have a working S3-compatible service and SFTP server available locally, so that I can develop and test storage targets without external services
12. As an operator, I want the local Docker S3 service to have a pre-created bucket, so that I can immediately create and test an S3 storage target without manual setup
13. As an operator, I want the local Docker SFTP server to have a pre-created user and directory, so that I can immediately create and test an SFTP storage target without manual setup
14. As an operator, I want the connection test to not modify anything at the destination (no test files, no writes), so that testing doesn't interfere with real backup data
15. As an operator, I want the "Test Connection" button to show a loading state while the test is running, so that I know it's working (existing UI pattern, already implemented)

## Implementation Decisions

### Connection Test Approach: Read-Only Checks

Each target type uses a minimal, non-destructive check:

| Type | Check | What it proves |
|------|-------|---------------|
| S3 | `HeadBucket` | Credentials are valid, endpoint is reachable, configured bucket exists |
| Local | `fs.access(path, W_OK)` | Path exists and is writable by the backend process |
| SFTP | SSH connect → SFTP session open → `stat(path)` | Host reachable, port open, credentials authenticate, configured path exists |

No writes, no test files, no uploads. The test answers "can I reach this?" not "can I write here?"

### Connection Test Response Contract

The endpoint always returns HTTP 200 when the target exists in the database. The response body is a discriminated union:

```
Success: 200 { success: true, message: "Connected to S3 bucket 'backups'" }
Failure: 200 { success: false, error: "Connection refused on localhost:2222" }
```

HTTP 404 is reserved for "storage target not found in database" (API-level error, not a connection failure). This changes the current backend return type from `{ success: boolean, message: string }` to a proper discriminated union where failure uses `error` instead of `message`. The frontend API client needs a minor update to read `data.success` from the 200 response body instead of assuming all 200s are success.

### Client Libraries

- **S3**: `@aws-sdk/client-s3` — industry standard, works with any S3-compatible service via `forcePathStyle: true`. The Storage Target fields (`s3_endpoint`, `s3_region`, `s3_bucket`, `s3_access_key`, `s3_secret_key`) map 1:1 to the `S3Client` constructor.
- **SFTP**: `ssh2` — low-level, lightweight, full control over SSH lifecycle. For a connection test (connect → authenticate → open SFTP → stat → disconnect), the raw API is sufficient without the `ssh2-sftp-client` wrapper.

### Module Structure: Connection Testers (Deep Module Pattern)

Following ADR-0001 (deep modules — `auth-service.ts` owns `better-auth`, `db.ts` owns `better-sqlite3`), each SDK is isolated behind its own module:

```
connection-testers/
  index.ts          ← exports testConnection(target) dispatcher
  s3-tester.ts      ← sole importer of @aws-sdk/client-s3
  sftp-tester.ts    ← sole importer of ssh2
  local-tester.ts   ← sole importer of node:fs/promises
```

Each tester exports a single async function: `testS3Connection(config)`, `testSFTPConnection(config)`, `testLocalConnection(config)`. The service function (`testStorageTargetConnection`) becomes async, fetches the raw row (unmasked secrets), dispatches to the appropriate tester, and returns the result. The route handler becomes async.

### `wrap()` Utility Fix

The current `wrap()` only catches synchronous errors via try/catch. Since the test connection route must be async (real network I/O), `wrap()` is updated to handle both sync and async handlers. The type signature accepts handlers that return `void | Promise<void>`. If the return value is a Promise, rejections are forwarded to `next()`. All 22 existing call sites (sync handlers) remain unaffected.

### SFTP Password Authentication

A new `sftp_password` column is added to the `storage_targets` table via migration (`ALTER TABLE ADD COLUMN`, idempotent — checks if column already exists). This change touches every layer:

- **DB**: New nullable TEXT column `sftp_password`
- **Backend types**: Added to `StorageTargetResponse`, `StorageTargetRow`
- **Backend Zod schemas**: `sftp_password` field added to create/update schemas. SFTP validation changes from "private key required" to "at least one of private key or password required" on create. On update, both remain optional (preserve existing).
- **Backend masking**: `maskSecret()` gains a fourth type `sftp_password`, masked as `••••••••` (same pattern as `s3_secret_key`). `applyTypeConditionalMasks()` masks `sftp_password` for SFTP targets, deletes it for non-SFTP targets.
- **Backend queries**: `sftp_password` added to SELECT lists and INSERT/UPDATE statements
- **Frontend types**: `sftpPassword?: string` added to `SFTPStorageTarget` union and `StorageTargetFormData`
- **Frontend mapper**: Maps `sftp_password` from API response to `sftpPassword`
- **Frontend form schema**: `sftpPassword` field added, validation updated to match backend rule
- **Frontend SFTP fields component**: New password `Input` field added (above the private key textarea)
- **Frontend API client**: `sftp_password` included in create/update payloads

### Timeouts

Hardcoded (not configurable via env vars):

- S3: 10 seconds (via `@aws-sdk/client-s3` request handler config)
- SFTP: 10 seconds (via `ssh2` `readyTimeout` option)
- Local: 5 seconds (via `AbortSignal.timeout`)

These are generous for localhost. If a remote service takes longer than 10s, something is wrong.

### Error Messages

Human-readable strings prefixed with the target type for quick scanning:

- `"S3: connection refused at localhost:9000"`
- `"S3: bucket 'backups' does not exist"`
- `"S3: authentication failed — check access key and secret key"`
- `"SFTP: connection refused at localhost:2222"`
- `"SFTP: authentication failed for user 'backupuser'"`
- `"SFTP: path '/backups' does not exist"`
- `"Local: path '/mnt/backups' does not exist"`
- `"Local: path '/mnt/backups' is not writable"`

No machine-readable error codes. The type prefix helps the operator identify which target failed when scanning toast notifications.

### Docker Compose Infrastructure

A `docker-compose.yml` at the project root provides local dev services:

**RustFS** (S3-compatible):

- Image: `rustfs/rustfs:latest`
- Ports: `9000` (S3 API), `9001` (web console)
- Credentials: `rustfsadmin` / `rustfsadmin`
- Data: Docker named volume `rustfs-data`
- Health check: curl against live endpoint

**Bucket init** (one-shot):

- Image: `amazon/aws-cli:latest`
- Depends on: RustFS healthy
- Creates bucket `backups` via `aws s3 mb`
- `|| true` to handle restarts gracefully

**SFTP** (atmoz/sftp):

- Image: `atmoz/sftp:latest`
- Port: `2222:22`
- User spec: `backupuser:backuppass:1001:100:backups`
- Auto-creates `backups/` writable directory under `/home/backupuser/`

Reference configuration for creating Storage Targets against local Docker services:

| Field | S3 Target | SFTP Target | Local Target |
|-------|-----------|-------------|--------------|
| Endpoint/Host/Path | `http://localhost:9000` | `localhost` | `/tmp/backups` (or any writable dir) |
| Region | `us-east-1` | — | — |
| Bucket | `backups` | — | — |
| Port | — | `2222` | — |
| Username | — | `backupuser` | — |
| Access Key / Password | `rustfsadmin` | `backuppass` | — |
| Secret Key / Private Key | `rustfsadmin` | _(empty)_ | — |
| Path | _(empty)_ | `backups` | `/tmp/backups` |

### CONTEXT.md Update

New term: **Connection Test** — an operator-initiated verification that a Storage Target is reachable using read-only checks. Not a guarantee that backups will succeed — it validates reachability and credentials, not permissions or capacity.

## Testing Decisions

### What Makes a Good Test

Tests verify external behavior, not implementation details. Connection tester tests verify that the tester returns the correct result shape for known-good and known-bad configurations. Route tests verify the HTTP response shape. Service tests verify the dispatch logic.

### Backend Connection Tester Tests

**Seam:** Direct function calls to each tester with real or mock configurations.

**Coverage per tester:**

- **Local tester**: Returns success for a path that exists and is writable. Returns error for a non-existent path. Returns error for a non-writable path.
- **S3 tester**: Returns success for valid credentials + existing bucket. Returns error for connection refused (no service running). Returns error for bad credentials. Returns error for non-existent bucket.
- **SFTP tester**: Returns success for valid password auth + existing path. Returns success for valid key auth + existing path. Returns error for connection refused. Returns error for bad password. Returns error for non-existent path.

### Backend Service Tests (Updated)

The existing stub tests (`returns fake success for existing target`) are replaced with tests that verify:

- Service dispatches to the correct tester based on target type
- Service returns 404 for non-existent/deleted targets (unchanged)
- Service returns the tester's result shape (success or failure)

### Backend Route Integration Tests (Updated)

The existing stub route tests are replaced with tests using the Local tester (which doesn't need Docker services):

- POST returns success for a local target pointing at a writable path
- POST returns failure for a local target pointing at a non-existent path
- POST returns 404 for non-existent/deleted targets (unchanged)

### Docker-Dependent Tests

S3 and SFTP tester tests that hit real services are marked for manual verification against Docker Compose. They are not part of the `vitest run` suite (which runs without Docker). This is acceptable because:

- The Local tester tests cover the dispatch/response contract
- S3/SFTP testers follow the same pattern and can be verified manually
- Integration against real services is verified during development using Docker Compose

## Development Path

The implementation is broken into 6 vertical slices:

```
01-docker-compose ──────────────────────────┐
                                            │
02-local-tester+foundation+response ────────┤
                                            │
03-backend-sftp-password ───────────────────┤
                                            │
04-frontend-sftp-password ← 03              │
                                            │
05-backend-remote-testers ← 02, 03 ─────────┤
                                            │
06-frontend-verify ← 02, 04, 05 ────────────┘
```

| Step | Issue | Type | Blocked by | Complexity |
|---|---|---|---|---|
| 01 | [Docker Compose infrastructure](./issues/01-docker-compose-infrastructure.md) | AFK | None | Low |
| 02 | [Local tester + module foundation + frontend response contract](./issues/02-local-tester-and-module-foundation.md) | AFK | None | **High** |
| 03 | [Backend — SFTP password](./issues/03-backend-sftp-password.md) | AFK | None | Medium |
| 04 | [Frontend — SFTP password field](./issues/04-frontend-sftp-password.md) | AFK | 03 | Medium |
| 05 | [Backend — S3 + SFTP connection testers](./issues/05-backend-remote-testers.md) | AFK | 02, 03 | **High** |
| 06 | [Frontend — Verify connection testers](./issues/06-frontend-verify-connection-testers.md) | AFK | 02, 04, 05 | Low |

**Parallelism:**

- 01, 02, 03 can all start immediately (parallel)
- 04 can start as soon as 03 is done
- 05 can start as soon as both 02 and 03 are done
- 06 is the final integration slice, starts after 02, 04, and 05 are done

**Critical path:** 02 + 03 (parallel) → 05 → 06

## Out of Scope

- **Auto-test on create/update**: The test only runs when the operator clicks the button. No automatic testing during save operations.
- **Write-and-verify tests**: The test does not upload a test file or write a test object. Read-only checks only.
- **Configurable timeouts**: Timeouts are hardcoded. Making them configurable (per-target or via env vars) is a future enhancement.
- **Connection test history**: No record of past test results. Each test is ephemeral — fire and forget.
- **Health monitoring / periodic testing**: No background job that periodically tests all targets. This is operator-initiated only.
- **App ↔ Target assignment**: Still a future feature. Connection testing validates targets, not routing.
- **Encryption at rest for secrets**: Secrets (including the new `sftp_password`) remain plaintext in SQLite.

## Further Notes

- RustFS was chosen over MinIO because it is Apache 2.0 licensed (MinIO is AGPL v3), lightweight, and claims 100% S3 API compatibility. For local dev, either would work.
- The `atmoz/sftp` image is based on OpenSSH and supports both password and key authentication. It auto-creates user directories from the command spec, making it zero-config for local testing.
- The `amazon/aws-cli` init container adds ~100MB to the first `docker compose up` but is cached thereafter. It eliminates the manual step of creating a bucket via the RustFS console.
- The SFTP `sftp_path` test uses `stat()` to verify the path exists and is accessible. The atmoz/sftp container chroots users to their home directory, so the configured path should be relative to the chroot (e.g., `backups` resolves to `/home/backupuser/backups` inside the container).

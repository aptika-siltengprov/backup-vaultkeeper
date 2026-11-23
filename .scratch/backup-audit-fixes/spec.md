# Spec: Backup Audit Fixes (Upload Limits, Client Rate Limiting, Result Validation & Client Docs)

Status: ready-for-agent

## Problem Statement

Operators running MeeAtWork in production and integrating self-hosted **Projects** with the backup orchestration API currently hit three reliability and developer-experience failures:

1. **Backup uploads fail at the Nginx gateway:** Any local **Storage Target** backup archive larger than 10 MB is rejected by Nginx with `413 Content Too Large`, and any built-in RustFS S3 upload larger than 1 MB — including **100% of S3 Multipart Uploads** (since S3 requires non-final parts of at least 5 MiB) — is rejected with `413 Content Too Large`. In addition, Nginx buffers request bodies and enforces a 60-second proxy timeout, while the Node 24 backend server enforces a default 5-minute request timeout, causing slow multi-GB local uploads and downloads to fail mid-transfer.
2. **Large streaming backups and multi-Project hosts hit `429 Too Many Requests`:** A single global IP rate limit (`100` requests per `15 minutes`) governs both operator browser traffic and `Backup Key`-authenticated client endpoints. Streaming an S3 **Multipart Upload** of ~1.55 GiB or larger (using 16 MiB chunks, one part-signing request per chunk) or running scheduled backups for multiple **Projects** behind the same NAT/Docker host exhausts the shared IP bucket mid-upload and fails the **Backup Job**.
3. **In-app client integration docs generate broken `/result` requests and the backend fails jobs silently on missing `file_name`:** The `/client-docs` page's copyable `/result` snippets send `file_path` and `file_size_bytes` instead of `file_name` and `bytes_uploaded`, causing guaranteed `400 Bad Request` errors. Meanwhile, the backend `/result` validation schema allows `status: "success"` without `file_name`; omitting it passes validation, triggers **Backup File Verification** against a `null` path, records a failed verification, and permanently marks the **Backup Job** `failed` with HTTP `200 OK` (preventing a retry). Finally, selecting a **Project** in the `/client-docs` configuration bar is a no-op (compounded by a camelCase/snake_case response mismatch that leaves `defaultStorageTargetId` as `null` at runtime), there is no editable Storage Target ID input, and the page omits documentation for active job discovery (`/active`) and S3 **Multipart Uploads**.

## Solution

Resolve all three issues cleanly across the gateway, backend API, and frontend client documentation:

1. **Unblock streaming backup transfers:** Configure Nginx (both full and lean production configs) with dedicated streaming locations for local **Backup Job** uploads (`PUT /api/backup-jobs/:id/upload`), **Backup Job** downloads (`GET /api/backup-jobs/:id/download`), and built-in RustFS S3 endpoints (`/rustfs/`, `/backups`) using unlimited body size (`client_max_body_size 0`), disabled request/response buffering as appropriate, HTTP/1.1 upstream proxying, and 30-minute timeouts matching the default **Backup Job** lease. Disable Node 24's 5-minute server-level `requestTimeout` on the backend HTTP server so long-running local streams are governed by Nginx timeouts and **Backup Job** leases.
2. **Decouple client backup traffic from the browser IP rate limiter:** Exempt only `Backup Key`-authenticated client endpoints from the global browser IP limiter and protect them with a two-layer limiter: a strict pre-authentication IP limiter counting only failed/unauthenticated (`401`/`403`) attempts, followed by a generous, configurable **per-Project** post-authentication limiter (`2000` requests per `15 minutes` by default). Document `429 Too Many Requests` handling and part-number batching in `CLIENT.md`.
3. **Harden `/result` validation and fix `/client-docs`:** Require a non-empty `file_name` in the `/result` callback schema when `status` is `"success"` (returning `400 Bad Request` while keeping the **Backup Job** `in_progress` and continuing to ignore optional `file_path`). Fix the `/client-docs` `/result` snippets to send `file_name` and `bytes_uploaded`, fix **Project** loading and camelCase/snake_case mapping so selecting a **Project** pre-fills its **Default Storage Target** ID (falling back to `1`), add an editable Storage Target ID field to the configuration bar, and add full `curl` / `TypeScript` / `Python` sections for `GET /api/backup-jobs/active` and all four S3 **Multipart Upload** endpoints.

## User Stories

1. As an operator deploying MeeAtWork with Docker Compose, I want local **Storage Target** backup uploads larger than 10 MB to stream through the Nginx gateway without hitting `413 Content Too Large`, so that real-world database and file backups succeed.
2. As an operator using the built-in RustFS S3 **Storage Target** through the Nginx gateway, I want single-PUT uploads larger than 1 MB and **Multipart Upload** parts (>= 5 MiB) to succeed without hitting `413 Content Too Large`, so that S3 backups work out of the box.
3. As an operator transferring multi-GB local backups over slower networks, I want Nginx to stream uploads without buffering the full body to disk and to allow up to 30 minutes per upload/download transfer, so that the gateway container does not run out of memory or time out at 60 seconds.
4. As an operator running long-running local backup uploads to the Node 24 backend, I want the backend HTTP server not to abort active streaming uploads after 5 minutes, so that transfers are bounded by the Nginx timeout and **Backup Job** lease rather than Node's default request timeout.
5. As an operator downloading a large backup archive from the UI, I want Nginx to stream the download without response buffering and with a 30-minute read timeout, so that large downloads begin immediately and do not time out.
6. As a security-conscious operator, I want general `/api/` endpoints (such as Project Logo uploads and JSON APIs) to retain their existing 10 MB body-size cap, so that removing the upload cap for backups does not weaken general API protection.
7. As a client integration streaming a multi-GB S3 **Multipart Upload** (e.g., 16 MiB chunks), I want authenticated **Backup Key** requests to have a high per-**Project** rate limit (`2000` requests per `15 minutes` by default), so that large backups do not fail mid-upload with `429 Too Many Requests`.
8. As an operator hosting multiple self-hosted **Projects** on the same server or behind a single NAT IP, I want each **Project** to have its own independent authenticated rate-limit bucket, so that synchronized scheduled backups do not throttle one another.
9. As an operator using the MeeAtWork web UI from the same network as backup clients, I want client backup traffic not to consume the browser IP rate-limit bucket, so that the dashboard remains responsive during large backups.
10. As a security-conscious operator, I want unauthenticated or invalid **Backup Key** requests (`401`/`403`) to remain strictly IP-rate-limited, so that separating client backup limits does not open a brute-force or DoS vector.
11. As a security-conscious operator, I want operator-authenticated browser routes under `/api/backup-jobs` (such as listing, triggering, cancelling, downloading, and verifying jobs) to remain covered by the global browser IP rate limiter, so that only machine-to-machine client endpoints use the per-**Project** limiter.
12. As a self-hosting operator, I want to configure the per-**Project** backup-client rate-limit window and max requests via environment variables, so that I can tune quotas for unusually large or frequent backup workloads.
13. As a developer reading `CLIENT.md`, I want `429 Too Many Requests` documented in the error reference along with a note on batching `part_numbers` (up to 100 per request), so that I know how to handle throttling and minimize API round-trips.
14. As a developer copying the `/result` snippet from `/client-docs`, I want the `curl`, `TypeScript`, and `Python` examples to send `file_name` and `bytes_uploaded`, so that the snippet works immediately against the backend API.
15. As a client integration that accidentally omits `file_name` when reporting `status: "success"` to `/result`, I want the backend to reject the request with `400 Bad Request` and leave the **Backup Job** `in_progress`, so that I receive a clear validation error and can retry without permanently failing the job.
16. As a legacy client integration that still includes `file_path` alongside a valid `file_name` on `/result`, I want the backend to continue accepting the request while ignoring `file_path` and deriving the canonical path server-side, so that backward compatibility and path-traversal isolation are preserved.
17. As an operator using `/client-docs`, I want selecting a **Project** in the configuration bar to populate the snippets with that **Project**'s **Default Storage Target** ID (falling back to `1` if none is configured), so that the snippets match my **Project**'s actual configuration.
18. As an operator using `/client-docs`, I want an editable **Storage Target ID** input in the configuration bar, so that I can override the target ID in all snippets without editing copied code by hand.
19. As an operator using the MeeAtWork dashboard and `/client-docs`, I want Project API responses to map `defaultStorageTargetId` reliably regardless of camelCase or snake_case payload keys, so that **Default Storage Target** metadata is never silently lost as `null`.
20. As a developer integrating crash recovery or large streaming S3 backups from `/client-docs`, I want interactive copyable `curl`, `TypeScript`, and `Python` snippets for `GET /api/backup-jobs/active` and all four S3 **Multipart Upload** endpoints (`initiate`, `parts`, `complete`, `abort`), so that `/client-docs` matches the full API surface documented in `CLIENT.md`.

## Implementation Decisions

### Gateway & Streaming Limits (P0-1)
- **Nginx configuration (both full and lean production configs):**
  - Retain `client_max_body_size 10m` on the general `/api/` prefix location.
  - Add a regex location matching `PUT /api/backup-jobs/<id>/upload` with `client_max_body_size 0`, `proxy_request_buffering off`, `proxy_http_version 1.1`, `proxy_read_timeout 30m`, and `proxy_send_timeout 30m` (alongside the standard forwarding headers).
  - Add a regex location matching `GET /api/backup-jobs/<id>/download` with `proxy_buffering off`, `proxy_http_version 1.1`, and `proxy_read_timeout 30m` (alongside the standard forwarding headers).
  - In the full Nginx config (which proxies RustFS), configure the RustFS API and backups bucket locations with `client_max_body_size 0`, `proxy_request_buffering off`, `proxy_http_version 1.1`, `proxy_read_timeout 30m`, and `proxy_send_timeout 30m`.
- **Backend HTTP server:**
  - Set `server.requestTimeout = 0` on the Node HTTP server at startup so Node 24's 5-minute default does not prematurely terminate slow streaming uploads; transfer duration is bounded by Nginx's 30-minute proxy timeout and the **Backup Job** lease, while JSON endpoints remain bounded by Express's `256kb` body parser limit.

### Backup-Client Rate Limiting (P0-2)
- **Global IP limiter scoping:**
  - Update the global IP rate limiter's `skip` predicate to skip only the exact `Backup Key`-authenticated client endpoints under `/api/backup-jobs/*` (`/start`, `/active`, `/report`, `/:id/heartbeat`, `/:id/upload-url`, `/:id/upload`, `/:id/result`, and `/:id/multipart-uploads*`). Operator browser endpoints (`requireAuth`) under `/api/backup-jobs` remain governed by the global `100 req / 15 min` IP limiter.
- **Two-layer backup-client rate limiter:**
  - **Layer 1 (Pre-auth IP limiter):** Mounted before `requireBackupKey` on backup-client routes, reusing the existing auth rate-limit window and max (`20` attempts per `5 minutes` per IP by default) and counting only failed authentication responses (`401`/`403`) via `skipSuccessfulRequests` / `requestWasSuccessful`. Valid authenticated requests do not increment this counter.
  - **Layer 2 (Post-auth per-Project limiter):** Mounted immediately after `requireBackupKey`, keyed by `project:<projectId>` with defaults of `2000` requests per `15 minutes` (`900000` ms).
- **Configuration & deployment:**
  - Add `backupClientRateLimitWindowMs` (`BACKUP_CLIENT_RATE_LIMIT_WINDOW_MS`, default `900000`) and `backupClientRateLimitMaxRequests` (`BACKUP_CLIENT_RATE_LIMIT_MAX_REQUESTS`, default `2000`) to backend config, `.env.example`, backend test env config, and both Docker Compose files.
- **Client documentation:**
  - Add `429 Too Many Requests` to the Common Error Responses table in `CLIENT.md` and include a concise note in the **Multipart Upload** section recommending batching `part_numbers` (up to 100 per call) for high-throughput or very large uploads.

### Result Validation & `/client-docs` (P0-3)
- **Backend `/result` callback schema:**
  - In `resultCallbackSchema`, require a non-empty `file_name` when `status === 'success'` (returning `400 Bad Request` on missing/null/empty `file_name`), preventing `reportResult` from running **Backup File Verification** on a `null` path and permanently failing the job with HTTP `200`.
  - Keep optional `file_path` accepted in the schema and ignored server-side so existing clients and the canonical-path security contract remain intact.
- **Frontend Project loading & mapper compatibility:**
  - Switch the `/client-docs` route loader to use `listProjects()` from the `projects` feature barrel instead of the legacy `fetchApps()` helper.
  - Also update `mapAppResponse()` in the `backup` feature to accept both camelCase (`defaultStorageTargetId`, `logoPath`, `backupSchedule`, `verificationSchedule`, `createdAt`, `updatedAt`) and snake_case keys so remaining `fetchApps()` callers (such as the dashboard) no longer lose `defaultStorageTargetId`.
- **Frontend `/client-docs` UX & modular structure:**
  - Wire `handleSelectApp` in `ClientDocsPage` to set `storageTargetId` to `project.defaultStorageTargetId ?? 1` (and reset to `1` when `"none"` is selected).
  - Add an editable **Storage Target ID** input to `ClientDocsConfigBar` (keeping valid numeric fallback when generating JSON snippets).
  - Update `getResultSnippets` (`curl`, `TypeScript`, `Python`) to send `file_name` and `bytes_uploaded` instead of `file_path` and `file_size_bytes`.
  - Add full `curl`, `TypeScript`, and `Python` copyable snippet sections for `GET /api/backup-jobs/active` and all four S3 **Multipart Upload** endpoints (`initiate`, `parts`, `complete`, `abort`), splitting `ClientDocsPage` and the snippet builders into cohesive modules to respect the project's modular architecture and soft file-size ceilings.

## Testing Decisions

- **What makes a good test:** Test observable external behavior at the highest practical seam (HTTP status codes, response bodies, database state transitions, and rendered DOM/clipboard output), never internal middleware wiring or private helper implementation details.
- **Backend HTTP seam (`supertest` against `buildApp()`):**
  - *Prior art:* Existing backup-job route integration tests (`backup-jobs-result.routes.test.ts`, `backup-jobs-multipart.routes.test.ts`, `backup-jobs-start.routes.test.ts`).
  - *Rate limiting:* Build an app instance with low test-configured limits and verify: (1) authenticated **Backup Key** requests are isolated per **Project** and are not blocked by the global browser IP limit, (2) invalid/missing **Backup Key** requests hit `429 Too Many Requests` at the pre-auth IP limit, and (3) browser `requireAuth` routes under `/api/backup-jobs` remain governed by the global IP limit.
  - *Result validation:* Verify `POST /api/backup-jobs/:id/result` with `status: "success"` and omitted/null/empty `file_name` returns `400 Bad Request`, leaves the **Backup Job** `in_progress`, and creates no `backup_file_verifications` row; verify existing canonical-path test (sending `file_path` alongside `file_name`) still passes.
- **Frontend Page & Mapper seam (Vitest + Testing Library):**
  - *Prior art:* Existing `-client-docs.test.tsx` route test and frontend mapper tests.
  - *`ClientDocsPage`:* Verify selecting a **Project** updates `storage_target_id` in snippets from `defaultStorageTargetId` (and falls back to `1` when `null`), editing the Storage Target ID input updates snippets, `/result` snippets emit `file_name` and `bytes_uploaded` (and not `file_size_bytes` or `file_path`), and `/active` plus all four **Multipart Upload** endpoints render copyable snippets.
  - *`mapAppResponse`:* Unit test verifying both camelCase and snake_case `defaultStorageTargetId` payloads map correctly.
- **Gateway / Infrastructure verification:**
  - Validate both Nginx configurations syntactically (e.g., `nginx -t` or Docker gateway build) since no unit-test harness exists for Nginx configs.

## Out of Scope

- Changing SFTP **Storage Target** behavior (disabled per ADR-0016).
- Adding distributed/Redis-backed rate-limit storage (MeeAtWork runs as a single self-hosted backend instance using in-memory rate limiting).
- Rewriting the `CLIENT.md` streaming Python example to implement client-side part-number pre-batching (only a concise tip is added).
- Migrating other legacy `fetchApps()` callers outside `/client-docs` to `listProjects()` (beyond fixing `mapAppResponse` compatibility).
- Adding a configurable per-Project disk quota or hard byte-size cap on local **Storage Targets**.

## Further Notes

- Aligns with **ADR-0014** (unified **Project** entity across domains), **ADR-0017** (job-bound lifecycle), **ADR-0018** (S3 presigned **Upload Grants**), and **ADR-0019** (S3 **Multipart Upload Grants**).
- The three areas (P0-1 gateway/server timeouts, P0-2 rate limiting, P0-3 `/result` schema & `/client-docs`) are cleanly decoupled and can be implemented and committed as three independent logical commits.

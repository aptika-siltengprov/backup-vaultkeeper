# Backup Feature Production-Readiness Audit

**Date:** 2026-11-24  
**Scope:** Backup feature only (`apps/backend/src/modules/backup`, `apps/frontend/src/features/backup`, `scheduler.ts`, `nginx/`, `compose*.yaml`, `Dockerfile`s)

---

## Overall Readiness Rating: **6.5 / 10**

*Strong core architecture, not yet prod-deployable without P0/P1 fixes.*

| Dimension | Score | Summary |
| --- | :---: | --- |
| **Core Architecture & Protocol** | **8.5 / 10** | Solid job-bound lifecycle (ADR-0017), S3 presigned Upload Grants (ADR-0018), S3 Multipart Uploads with O(1) `HeadObject` ETag verification (ADR-0019), idempotency keys, dual-layer rate limiting, and good `CLIENT.md` spec. |
| **Correctness & Edge Cases** | **6.0 / 10** | Several real bugs & race conditions (`s3_path` leading-slash mismatch, trigger timeout crash, multipart orphan leaks, local upload concurrency/lease gaps). |
| **Security & Isolation** | **7.5 / 10** | Raw S3 credentials never leave the manager; SHA-256 Backup Keys, AES-256-GCM at rest, `realpath` symlink guards. Gaps: unbounded local upload size (disk DoS), unbounded trigger error body, minor SSRF range gaps. |
| **Performance & Scale** | **5.5 / 10** | `scryptSync` runs uncached on every secret decrypt (blocks event loop); missing `project_id` index on `backup_jobs`; full-table scan in `getBackupSummariesByProjectIds`; unpaginated job list. |
| **Deployment & Operations** | **4.5 / 10** | Both Dockerfiles are broken after the pnpm migration, `/app/backups` has root ownership (breaks local targets), `compose.yaml` Nginx crashes without `--profile sftp`, no retention/alerting, abrupt scheduler shutdown. |

> **Test Baseline:** Ran backend backup tests (`28/29` files, `173/175` tests passed). One suite fails due to FK cleanup order in `apps/backend/src/modules/backup/jobs/backup-jobs-trigger-concurrency.test.ts` (`DELETE FROM storage_targets` before `projects`).

---

## P0 — Blockers (Will Break in Production)

### 1. Dockerfiles fail to build & Local Storage Targets fail with `EACCES`
- `apps/backend/Dockerfile` and `nginx/Dockerfile` run `COPY package.json package-lock.json ./` and `npm ci`, but the repo uses `pnpm` and has **no `package-lock.json`**. `docker compose build` will fail immediately.
- `apps/backend/Dockerfile` creates and chowns `/app/data` and `/app/uploads` to `appuser`, but **not `/app/backups`**. When Docker initializes the `meebackup-backups` volume in `compose.prod.yaml`, `/app/backups` is created as `root:root` (`0755`), causing every Local Storage Target upload/test to fail with `EACCES`.
- `nginx/nginx.conf` unconditionally proxies `sftp:22`, while `sftp` in `compose.yaml` is behind `profiles: [sftp]`. Starting `compose.yaml` without `--profile sftp` crashes Nginx at boot (`host not found in upstream "sftp:22"`).

### 2. S3 `s3_path` leading-slash mismatch breaks Verification & Download
- Uploads use `buildS3ObjectKey` (`apps/backend/src/modules/backup/jobs/backup-s3-job-guards.ts`), which strips leading slashes (`'/backups'` → `'backups/1/bk_.../file'`).
- Verification and downloads use `S3StorageDriver.resolveKey` (`apps/backend/src/modules/backup/storage-drivers/s3-driver.ts`), which calls `path.join(basePath, filePath)` and **preserves** the leading slash (`'/backups/1/bk_.../file'`).
- `storage-targets.schemas.ts` allows leading slashes in `s3_path`. Any S3 target configured with `/backups` will upload to one key and **100% fail verification and download with 404**.
- **Fix:** Normalize `s3_path` using the same helper (`buildS3ObjectKey`) in both `S3StorageDriver.resolveKey` and upload services (and strip leading/trailing slashes on write).

---

## P1 — High-Priority Bugs & Unmitigated Production Risks

### 3. `scryptSync` runs uncached on every encrypt/decrypt (Event-Loop Blocking)
- `apps/backend/src/utils/encryption.ts` calls `crypto.scryptSync(secret, ...)` on **every** `encrypt()` and `decrypt()` call (~30–50ms CPU block each).
- Every `getStorageTargetWithSecrets()` call decrypts both `s3_access_key` and `s3_secret_key` (~60–100ms event-loop freeze per request). During a multipart upload signing parts in batches, this stalls the entire Express API (auth, downloads, heartbeats, uptime).
- **Fix:** Memoize the derived 32-byte key by `secret` in `encryption.ts`.

### 4. Outbound trigger timeout / concurrent cancel crashes `dispatchTrigger`
- In `apps/backend/src/modules/backup/jobs/backup-jobs.trigger.ts`, if `sendTrigger()` fails (e.g., 10s timeout after the client actually received the trigger and called `/heartbeat`, or the operator cancelled the job while `fetch()` was in flight), `updateStatus(ctx.job.id, 'rejected', ...)` throws `400 Invalid status transition from 'in_progress' to 'rejected'`.
- **Fix:** Re-read the job inside a transaction and only transition to `rejected` if `status === 'triggered'`.

### 5. Local backup upload (`PUT /upload`): Disk DoS, non-atomic writes, and lease expiry
- **No size limit:** `nginx/nginx.prod.conf` sets `client_max_body_size 0` and `apps/backend/src/modules/backup/jobs/backup-upload.service.ts` streams unbounded bytes to disk. A buggy/compromised client with a valid Backup Key can fill the disk and crash SQLite. Add a configurable max upload byte limit (e.g., `BACKUP_LOCAL_UPLOAD_MAX_BYTES`).
- **Non-atomic write:** Streams directly to `destPath`. Two concurrent `PUT /upload` calls with the same `file_name` corrupt the file, and an abort `unlink`s the other's file. Write to a sibling temp file and `rename()` after SHA-256 validation.
- **No lease renewal during upload:** A local upload lasting longer than `BACKUP_JOB_LEASE_MINUTES` (30m) can finish `200 OK` after the scheduler already swept the job to `lease_expired`, causing `/result` to fail with `409`. Refresh the lease periodically (or on completion) while bytes are flowing.

### 6. Orphaned S3 Multipart Uploads in 4 unmitigated paths
Open S3 multipart uploads incur storage cost indefinitely if not aborted. Four paths bypass `abortOpenMultipartUploadForJob`:
1. `apps/backend/src/modules/backup/jobs/backup-jobs.store.ts`: `getActiveJobForProject()` calls `sweepExpiredJobs()` instead of `sweepExpiredJobsWithBestEffortCleanup()`. Once swept to `failed`, future sweeps never see it again.
2. `apps/backend/src/modules/backup/jobs/backup-jobs.store.ts`: `rejectInFlightJobsForProject()` (project archive) marks jobs `rejected` without aborting open multipart uploads.
3. `apps/backend/src/modules/backup/jobs/backup-jobs-lifecycle.service.ts`: When `reportResult` fails on `verification_failed` (e.g. client forgot to call `/complete`), it does not abort the open multipart upload.
4. `apps/backend/src/modules/backup/jobs/backup-multipart-upload.service.ts`: If the job is cancelled or expires while `await createS3MultipartUpload(...)` is in flight, the `open` row is still inserted for a terminal job. Re-check job status inside a transaction before inserting (and abort on S3 if terminal).
- Also add an S3 bucket lifecycle rule recommendation (`AbortIncompleteMultipartUpload` after 1–2 days) as defense-in-depth.

### 7. Download stream FD/socket leak & mid-stream error handling
- `apps/backend/src/modules/backup/jobs/backup-jobs.routes.ts` pipes `stream.pipe(res)` without handling client disconnect (`res.on('close', ...)` → `stream.destroy()`) or destroying `res` when `stream` emits `'error'` after headers are sent. Disconnected downloads leak S3 HTTP connections and local file descriptors.
- **Fix:** Use `stream/promises` `pipeline(stream, res)` or explicitly wire `res.on('close')` + `res.destroy()`.

### 8. Nginx 60s timeout on `/result` and `/verify` for large single-PUT / local backups
- `nginx/nginx.prod.conf` only raises `proxy_read_timeout` for `/upload` and `/download`.
- `POST /api/backup-jobs/:id/result` and `POST /api/backup-jobs/:id/verify` fall into `location /api/` with Nginx's default **60s** timeout. For large local archives or single-PUT S3 archives without S3 `ChecksumSHA256` metadata (where `s3-driver.ts` streams `GetObject` to compute SHA-256), hashing >60s triggers a **504 Gateway Timeout**.

### 9. Missing S3 request timeouts on Multipart adapter & non-idempotent `/abort`
- `apps/backend/src/modules/backup/jobs/backup-multipart-s3.adapter.ts` creates `S3Client` **without** `NodeHttpHandler` timeouts (unlike `s3-driver.ts`, which sets `connectionTimeout: 10s, socketTimeout: 30s`). A hung S3 endpoint can stall multipart routes indefinitely.
- `abortMultipartUpload` (`apps/backend/src/modules/backup/jobs/backup-multipart-upload.service.ts`) does not treat S3 `NoSuchUpload` as idempotent, returning a raw `500` if S3 already expired/aborted the upload.

---

## P2 — Medium-Priority Improvements & Operational Gaps

### Performance & Database
- **Missing indexes:** `apps/backend/src/db-init-service.ts` indexes `backup_jobs(app_id, triggered_at DESC)`, **not** `backup_jobs(project_id, triggered_at DESC)`. All current queries filter by `project_id`, causing full table scans + temp sorts. Also add indexes on `backup_jobs(triggered_at DESC)` and `backup_job_multipart_uploads(backup_job_id, status)`.
- **Full-history table load:** `apps/backend/src/modules/backup/jobs/backup-summary.store.ts` (`getBackupSummariesByProjectIds`) loads **every historical `backup_jobs` row** for all requested projects into memory just to pick the latest job and latest success per project. Replace with a window function (`ROW_NUMBER()`) or correlated subqueries.
- **Unpaginated job history:** `apps/backend/src/modules/backup/jobs/backup-jobs.store.ts` (`listBackupJobsForApp`) has no `LIMIT` / cursor pagination.

### Scheduler & Reliability
- **Abrupt shutdown:** `apps/backend/src/scheduler.ts` calls `process.exit(0)` immediately on `SIGTERM` without waiting for `isTickInFlight` to finish or closing `db`.
- **Head-of-line blocking in scheduler:** Long-running `scheduleVerification` (streaming `GetObject` SHA-256 on large single-PUT S3 files) holds `isTickInFlight = true`, delaying lease sweeps and scheduled triggers; if >5 minutes, missed triggers beyond `MAX_CATCHUP_MINUTES` are silently dropped. Separate verification ticks or run verification with its own in-flight guard.
- **Startup race & health observability:** `scheduler` in `compose.prod.yaml` lacks `depends_on: backend: condition: service_healthy` (causing concurrent `initDatabase()` + `runAuthMigrations()` on cold start) and has no container healthcheck. Also, `apps/backend/src/platform/health/health-service.ts` ignores `process_heartbeats.status === 'error'` when reporting scheduler health.

### API, Validation & Security Polish
- **Status code inconsistency:** `apps/backend/src/modules/backup/jobs/project-trigger.routes.ts` always returns `201` even when `job.status === 'rejected'`, whereas `backup-jobs.routes.ts` returns `502`.
- **Unbounded error body:** `apps/backend/src/modules/backup/apps/trigger-sender.ts` calls `await response.text()` with no byte cap; truncate (e.g. 2–4 KB) before storing in SQLite.
- **Non-transactional mutations:** `cancelJob` (`backup-jobs-lifecycle.service.ts`) and `deleteStorageTarget` (`storage-targets.store.ts`) check status outside `db.transaction()`. `deleteStorageTarget` also doesn't sweep expired jobs first, so a zombie expired job blocks target deletion.
- **Silent decryption fallback:** `apps/backend/src/modules/backup/storage-targets/storage-targets.store.ts` catches decrypt errors and returns raw ciphertext silently. If `BETTER_AUTH_SECRET` is misconfigured/rotated, log an error and fail loudly instead of sending ciphertext to S3.
- **Unvalidated numeric env vars:** `apps/backend/src/config/index.ts` parses `BACKUP_JOB_LEASE_MINUTES`, `BACKUP_JOB_MAX_RUNTIME_HOURS`, and `BACKUP_PRESIGNED_URL_TTL_SECONDS` via `Number()` without checking `Number.isFinite(...) && > 0`. A typo like `30m` causes `NaN` → `RangeError: Invalid time value` on every job.
- **SSRF & doc accuracy:** `apps/backend/src/platform/security/ssrf-guard.ts` doesn't block `100.64.0.0/10` (CGNAT/Tailscale) or IPv6 `::` (unspecified), and does not prevent DNS rebinding (accepted in ADR-0009, though `README.md` inaccurately claims TOCTOU protection and still documents retired `/credentials` and SFTP).
- **Local download `Content-Length`:** `apps/backend/src/modules/backup/storage-drivers/local-driver.ts` omits `contentLength`, so browsers cannot display progress or detect truncated local downloads.
- **Missing prod features (operational):** No retention/pruning policy (neither old backup files on S3/local nor old `backup_jobs`/`backup_file_verifications` rows) and no outbound alerting (webhook/email/Slack) when backups fail, verification fails, or projects become overdue — operators only notice if they check the dashboard.

---

## Recommended Fix Order Before Go-Live

1. **Unblock deployment (P0):** Fix both Dockerfiles for pnpm, `mkdir -p /app/backups && chown` in backend Dockerfile, remove/guard `sftp:22` in `nginx.conf`, and fix `S3StorageDriver.resolveKey` to use `buildS3ObjectKey`.
2. **Harden runtime (P1):** Cache `scryptSync` key in `encryption.ts`; cap + atomic-write + lease-refresh local uploads; close the 4 multipart orphan paths; wire `stream`/`res` cleanup on download; guard `dispatchTrigger` against concurrent state changes; raise Nginx timeout on `/result` & `/verify`; add S3 client timeouts on multipart adapter.
3. **Scale & ops hygiene (P2):** Add `backup_jobs(project_id, triggered_at DESC)` index, rewrite `getBackupSummariesByProjectIds` query, add pagination to job history, drain scheduler on `SIGTERM`, add `depends_on` + healthcheck for scheduler, and fix the FK cleanup order in `backup-jobs-trigger-concurrency.test.ts`.

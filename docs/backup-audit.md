# Backup Feature — Full Production Readiness Audit

**Date:** 2026-11-23  
**Scope:** End-to-end audit of MeeAtWork backup orchestration (`apps/backend`, `apps/frontend`, `nginx`, `compose*.yaml`, and `CLIENT.md`).

---

## 1. Executive Summary & Production Readiness

**Readiness Verdict: ~70–75% Ready (Conditional — Blocked by P0/P1 Infrastructure & Integration Issues)**

### What Is Strong & Production-Sound
- **Zero-credential S3 data plane** (`docs/adr/0018-s3-presigned-upload-grants.md`, `docs/adr/0019-s3-multipart-upload-grants.md`): Raw S3 credentials never leave the manager; clients receive short-lived, job-prefix-scoped (`<project_id>/<job_id>/<file_name>`) presigned `PUT` or multipart `UploadPart` grants clamped to `min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)` in `apps/backend/src/modules/backup/jobs/backup-upload-grant.service.ts` and `apps/backend/src/modules/backup/jobs/backup-multipart-upload.service.ts`.
- **Job lifecycle & concurrency control** (`docs/adr/0017-job-bound-lifecycle-and-credentials.md`): Enforces one active job per Project via a partial unique index (`idx_backup_jobs_one_active_per_project` in `apps/backend/src/db-init-service.ts`), a 30-second startup window, renewable 30-minute leases with a 24-hour hard runtime cap, `Idempotency-Key` support on `/start`, idempotent `/result` payloads, and `503` retryable verification responses in `apps/backend/src/modules/backup/jobs/backup-jobs-lifecycle.service.ts`.
- **Local path traversal & symlink protection**: Ancestor `realpath` checks and `X-Content-SHA256` digest verification with automatic partial-file cleanup on mismatch or stream abort in `apps/backend/src/modules/backup/jobs/backup-upload.service.ts` and `apps/backend/src/modules/backup/storage-drivers/local-driver.ts`.
- **Proactive SFTP disablement**: SFTP is reversibly disabled pending host-key, SSRF, and path isolation hardening (`docs/adr/0016-disable-sftp-storage-targets.md`).

### Summary of Blockers
Real production workflows will currently fail due to **Nginx body-size limits**, **rate limiting on multipart uploads**, **broken client-docs snippets**, **stale/broken dashboard & project-config UI bindings**, **unvalidated cron expressions**, and **unmitigated operational risks** (no retention/pruning, orphaned artifacts, `GetObject` verification timeouts, and SSRF edge cases).

---

## 2. What Is Currently Failing or Broken (P0 / P1 Blockers)

### P0-1: Nginx Gateway Rejects Local Backups > 10 MB and Built-In RustFS S3 Uploads > 1 MB (`413 Content Too Large`)
- **Where:**
  - `nginx/nginx.prod.conf` (`L51-L60`, `location /api/`)
  - `nginx/nginx.conf` (`L60-L70`, `location /api/`; `L81-L98`, `location /rustfs/` and `location /backups`)
- **Why it fails:**
  - `location /api/` sets `client_max_body_size 10m;` (intended for project logos). Because local backup streaming uses `PUT /api/backup-jobs/:id/upload`, **every local backup archive > 10 MB is rejected by Nginx with `413`** before reaching the backend.
  - `location /rustfs/` and `location /backups` in `nginx/nginx.conf` have no `client_max_body_size` directive and inherit Nginx's default `1m` limit—blocking any S3 upload or multipart part (S3 requires parts >= 5 MiB) routed through the gateway.
  - Neither location disables `proxy_request_buffering` or extends `proxy_read_timeout` / `proxy_send_timeout` beyond Nginx's 60-second default.
- **Fix:** Add a dedicated `location ~ ^/api/backup-jobs/[^/]+/upload$` (and configure `/rustfs/`, `/backups`) with `client_max_body_size 0;` (or a configurable high limit), `proxy_request_buffering off;`, and extended proxy timeouts.

### P0-2: Global Rate Limiter (`100 req / 15 min` per IP) Breaks S3 Multipart Streaming & Multi-Client Hosts
- **Where:** `apps/backend/src/app.ts` (`L68-L76`), `apps/backend/src/config/index.ts` (`L91-L92`).
- **Why it fails:**
  - A global `express-rate-limit` of `100` requests per `15 minutes` per IP applies to all `/api/*` endpoints, including `requireBackupKey`-authenticated client endpoints.
  - The documented streaming multipart workflow in `CLIENT.md` (`L341-L347`) requests 1 presigned URL per 16 MiB chunk via `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts`. Any backup archive > ~1.5 GB (95+ part requests + `/start` + `/multipart-uploads` + `/heartbeat` + `/complete` + `/result`), or multiple self-hosted client apps running on the same server/NAT IP, will hit `429 Too Many Requests` mid-upload and fail.
- **Fix:** Exempt valid `requireBackupKey` requests from the browser IP rate limiter or scope a much higher per-Project / per-Backup-Key rate limit on `/api/backup-jobs/*`.

### P0-3: In-App Client Integration Snippets (`/client-docs`) Send Invalid `/result` Payloads & Schema Allows Missing `file_name`
- **Where:**
  - `apps/frontend/src/features/backup/components/client-docs/client-docs-snippets.ts` (`L125-L163`)
  - `apps/frontend/src/features/backup/components/client-docs/client-docs-page.tsx` (`L52-L58`)
  - `apps/backend/src/modules/backup/jobs/backup-jobs.schemas.ts` (`L115-L165`)
  - `apps/backend/src/modules/backup/jobs/backup-jobs-lifecycle.service.ts` (`L119-L121`)
- **Why it fails:**
  - `getResultSnippets` tells operators to send `"file_path"` and `"file_size_bytes"` to `POST /api/backup-jobs/<job_id>/result`.
  - The backend (`resultCallbackSchema`) requires `bytes_uploaded` (rejecting `file_size_bytes` with `400 Bad Request`), and `reportResult` ignores `file_path` and derives the path exclusively from `file_name`.
  - `resultCallbackSchema` does **not** require `file_name` when `status === 'success'`. If a client omits `file_name` (or sends `file_path` instead), Zod validation passes, `canonicalFilePath` becomes `null`, and `verifyArtifactOnTarget` marks the job as `failed` (`"Backup job has no file path recorded"`) with HTTP 200 instead of returning a `400` validation error.
  - In `client-docs-page.tsx`, selecting an App in the config bar executes `storageTargetId: prev.storageTargetId` (a no-op), and the page is missing sections for Multipart Uploads (`/multipart-uploads`) and active job discovery (`/active`).
- **Fix:** Update `getResultSnippets` to use `file_name` and `bytes_uploaded`; require `file_name` in `resultCallbackSchema` when `status === 'success'`; wire `handleSelectApp` to the project's `defaultStorageTargetId`; document multipart and `/active` endpoints in `/client-docs`.

### P1-1: Dashboard "Quick Trigger" Never Renders Projects & "Recent Backup Jobs" Row Clicks Navigate to `/projects/null`
- **Where:**
  - `apps/frontend/src/features/backup/api/apps-api.ts` (`L30-L35`)
  - `apps/frontend/src/features/backup/types/app.ts` (`L39-L57`)
  - `apps/backend/src/modules/projects/projects.store.ts` (`L42-L63`)
  - `apps/frontend/src/features/backup/components/dashboard/quick-trigger-section.tsx` (`L13-L65`)
  - `apps/frontend/src/features/backup/types/backup-job.ts` (`L66-L70`)
  - `apps/frontend/src/features/backup/components/dashboard/recent-jobs-table.tsx` (`L74-L80`)
- **Why it fails:**
  - `fetchApps()` calls `GET /api/projects`, which returns camelCase fields (`defaultStorageTargetId`, `logoPath`, etc.) and no nested `default_storage_target` object. `mapAppResponse` reads snake_case `app.default_storage_target_id` and `app.default_storage_target`, resulting in `defaultStorageTargetId: null` and `defaultStorageTarget: null` for every project. Consequently, `QuickTriggerSection` always filters out all projects and shows the empty state.
  - All new jobs created via `backup-jobs.trigger.ts` (`L142-L148`) or `backup-jobs-lifecycle.service.ts` (`L305-L314`) populate `project_id` and leave `app_id = NULL`. Because `mapBackupJobResponse` maps `appId: job.app_id` without falling back to `job.project_id`, clicking a job row in `RecentJobsTable` navigates to `/projects/null?tab=backups`.
- **Fix:** Align `fetchApps` / `mapAppResponse` with `GET /api/projects` (or use `features/projects` types directly) and map `appId: job.project_id ?? job.app_id` in `mapBackupJobResponse` (plus serialize `project_id` consistently in dashboard/job APIs).

### P1-2: Webhook URL Placeholder & Trailing-Slash Cause Double-Path or Redirect Failures
- **Where:** `apps/frontend/src/features/backup/components/backup-config-dialog.tsx` (`L121-L129`), `apps/backend/src/modules/backup/apps/trigger-sender.ts` (`L30-L74`).
- **Why it fails:**
  - `BackupConfigDialog` displays `placeholder="https://example.com/api/backup/trigger"`, while `sendTrigger` unconditionally constructs `const triggerEndpoint = `${appUrl}/api/backup/trigger``.
  - Entering the placeholder format causes the manager to POST to `https://example.com/api/backup/trigger/api/backup/trigger`.
  - Entering a base URL with a trailing slash (`https://example.com/`) causes the manager to POST to `https://example.com//api/backup/trigger`. Many reverse proxies/frameworks normalize `//` with a `301`/`308` redirect, which `sendTrigger` (`redirect: 'manual'`) immediately rejects as a failure.
- **Fix:** Change the placeholder to `https://example.com` (base URL) and strip trailing slashes (and warn/normalize if `/api/backup/trigger` is accidentally appended) in `sendTrigger` / project validation.

### P1-3: Creating a Project with `url` Does Not Generate a Trigger Token
- **Where:** `apps/backend/src/modules/projects/projects.store.ts` (`L102-L155` vs. `L241-L246`), `apps/backend/src/scheduler.ts` (`L27-L32`).
- **Why it fails:**
  - `createProject` accepts `url`, `defaultStorageTargetId`, and `backupSchedule`, but never creates `trigger_token_hash` / `trigger_token_encrypted` (only `updateProject` does so when `nextUrl && !current.trigger_token_hash`).
  - Any project created with `url` via `POST /api/projects` has `trigger_token_encrypted = NULL`: manual triggers fail with `400 Project has no backup webhook URL or trigger token configured`, and scheduled triggers in `scheduler.ts` silently skip the project.
- **Fix:** Generate and return `trigger_token` in `createProject` whenever `input.url` is provided.

### P1-4: Soft-Deleting a Storage Target Breaks Historical Downloads, Verifications, and In-Flight Multipart Aborts
- **Where:**
  - `apps/backend/src/modules/backup/storage-targets/storage-targets.store.ts` (`L81-L97`, `L231-L246`)
  - `apps/backend/src/modules/backup/jobs/backup-download.service.ts` (`L30`)
  - `apps/backend/src/modules/backup/jobs/backup-verification.service.ts` (`L71-L223`)
- **Why it fails:**
  - `getStorageTargetWithSecrets` filters by `WHERE id = ? AND deleted_at IS NULL`.
  - When a Storage Target is soft-deleted (`DELETE /api/storage-targets/:id`):
    1. Historical backups on that target can no longer be downloaded (`404 Storage target not found`) or manually verified (`404`).
    2. In `scheduleVerification`, if any of the last 3 successful jobs used a soft-deleted target, `verifyBackupFile` throws `404` (only `503` is caught), aborting the scheduled verification fallback loop.
    3. `deleteStorageTarget` does not clear `projects.default_storage_target_id` or check for active jobs.
- **Fix:** Add a separate internal helper (e.g., `getStorageTargetWithSecretsForJob`) that allows reading soft-deleted targets for historical download/verification/cleanup; handle `404` in `scheduleVerification` gracefully; clear `default_storage_target_id` (or block deletion while active jobs exist) on `deleteStorageTarget`.

### P1-5: Unvalidated Cron Strings Crash the Scheduler Loop & Non-Uniform Cron Schedules Miscalculate Overdue Status
- **Where:**
  - `apps/backend/src/modules/projects/projects.schemas.ts` (`L26-L44`)
  - `apps/frontend/src/features/backup/components/backup-config-dialog.tsx` (`L153-L184`)
  - `apps/backend/src/scheduler.ts` (`L27-L52`)
  - `apps/backend/src/scheduler-cron.ts` (`L20-L34`)
  - `apps/backend/src/modules/backup/jobs/backup-summary.domain.ts` (`L33-L63`)
  - `apps/backend/src/modules/backup/jobs/backup-overdue.domain.ts` (`L20-L71`)
- **Why it fails:**
  - **No cron validation on save:** Neither `createProjectSchema` / `updateProjectSchema` nor `BackupConfigDialog` validates `backupSchedule` or `verificationSchedule`. In `scheduler.ts`, `cronMatches(...)` is called *outside* the per-project `try/catch`; one project with a malformed cron expression throws in `cron.parse()` and aborts the tick for all remaining projects.
  - **Parser mismatch:** `scheduler-cron.ts` uses `node-cron` (supports 6-field expressions, day-of-week `7`, and month/day names), while `getNextCronRun` in `backup-summary.domain.ts` uses a custom 5-field numeric parser (`0..6` for day-of-week). Valid `node-cron` expressions like `0 2 * * 7` or `0 2 * * SUN` execute in the scheduler but return `nextScheduleRun: null` and `overdue: false` in the summary/overdue logic.
  - **Faulty overdue interval math for non-uniform schedules:** `getCronIntervalMs` in `backup-overdue.domain.ts` calculates the interval between the *next two future runs from `now`* (`second - first`) and adds it to `lastSuccessAt`. For a weekday schedule (`0 2 * * 1-5`), on Saturday `first` is Monday and `second` is Tuesday (`diff = 24h`), falsely flagging Friday's backup as **Overdue** all weekend.
- **Fix:** Validate 5-field cron expressions with `cron.validate(...)` on project create/update and in `BackupConfigDialog`; wrap `cronMatches` inside per-project `try/catch` in `scheduler.ts`; unify `getNextCronRun` and `scheduler-cron.ts`; compute overdue deadlines from `getNextCronRun(expr, lastSuccessAt)` rather than future-pair diffs.

---

## 3. What Can Fail and Has NO Mitigation Yet (Unmitigated Risks)

| Failure Scenario | Why It Happens / Current State | Impact | Recommended Mitigation |
| :--- | :--- | :--- | :--- |
| **1. Disk / Bucket Exhaustion (`ENOSPC`) — No Retention Policy** | Every job writes to `<project_id>/<job_id>/<file_name>`. There is no retention policy (keep last $N$ or $X$ days) and no file pruning anywhere in `modules/backup`. | Local volume (`meebackup-backups`) and S3 buckets grow without bound until disk fills to 100%, breaking all local backups (and potentially host disk/SQLite). | Add per-Project or per-Storage Target retention rules (e.g. `keep_last_n`, `keep_days`) executed by the scheduler to prune old artifacts and mark pruned jobs as `expired`/`archived`. |
| **2. Orphaned Files & Multipart Uploads on Failure, Cancel, Archive, or Delete** | 1) Local `/upload` or S3 upload writes files before `/result`; if `/result` fails verification or the job expires/cancels, uploaded files remain on disk/S3.<br>2) `deleteProject` (`projects.store.ts` `L321-L329`) cascades SQLite rows without deleting `<project_id>/...` artifacts or aborting open multipart uploads.<br>3) Archiving a project (`projects.store.ts` `L277-L280`) calls `rejectInFlightJobsForProject` without calling `abortOpenMultipartUploadForJob`. | Silent storage leaks on local disks and S3 (including billable uncompleted S3 multipart parts on project archive/delete). | Track uploaded artifact paths at `/upload` / `/upload-url` / `/complete` time; clean up artifacts on job failure/cancel/expiry; abort open multipart uploads on Project Archive and Permanent Delete. |
| **3. Multi-GB Single-PUT S3 Verification Timeout & OOM Risk** | If a client uses `/upload-url` without `sha256` (or the S3 provider does not return `ChecksumSHA256` on `HeadObject`), `S3StorageDriver.statOnce` (`s3-driver.ts` `L186-L203`) downloads the **entire object via `GetObjectCommand` up to 3 times** inside `POST /:id/result` and during scheduled/manual verification. | For multi-GB single-PUT archives, `/result` exceeds Nginx's 60s timeout (`504`) and saturates network/CPU on the 512 MB backend container. | Require `sha256` on `/upload-url` or fall back to `HeadObject` size + `ETag` verification when `ChecksumSHA256` is unavailable for objects above a size threshold (e.g. > 100 MB). |
| **4. Concurrent `/result` Retry Race & Non-Idempotent Multipart `/complete`** | 1) In `reportResult` (`backup-jobs-lifecycle.service.ts` `L108-L184`), `verifyArtifactOnTarget` runs asynchronously before state transition; a concurrent client retry sees `in_progress`, runs duplicate verification, and then fails in `updateStatus` with `400 Invalid status transition from 'success' to 'success'`.<br>2) In `completeMultipartUpload` (`backup-multipart-upload.service.ts` `L170-L201`), retrying `/complete` throws `409` if already completed, or `500 NoSuchUpload` if S3 completed but `HeadObject`/response failed before SQLite updated.<br>3) Raw AWS SDK errors (`EntityTooSmall`, `InvalidPart`, `NoSuchKey` on download) are not mapped to `AppError`, returning generic `500`s. | Client retries after transient network timeouts fail with `400`/`409`/`500` instead of succeeding idempotently. | Re-check `isTerminalStatus` + `isIdempotentResultMatch` inside a transaction after `verifyArtifactOnTarget` finishes; make `/complete` idempotent when `upload.status === 'completed'` and handle `NoSuchUpload` by checking `HeadObject`; map S3 4xx errors (`EntityTooSmall`, `InvalidPart`) to `400 AppError`. |
| **5. S3 Presigned URL Split-Horizon in Docker** | `issueS3UploadGrant` (`backup-upload-grant.service.ts` `L65-L67`) and `presignS3UploadParts` (`backup-multipart-s3.adapter.ts` `L71-L89`) sign URLs with `target.s3_endpoint`. | If `s3_endpoint` is an internal Docker DNS name (`http://rustfs:9000`), external clients cannot resolve the presigned URL; if it is an external URL, backend `HeadObject`/`CreateMultipartUpload` calls must hair-pin through the public gateway. | Support an optional `s3_public_endpoint` on S3 Storage Targets for presigning client Upload Grants while using `s3_endpoint` for internal backend S3 API calls. |
| **6. Scheduler Tick Blocking, Drift, & Contradiction with ADR-0011** | 1) `executeTick` (`scheduler.ts` `L22-L71`) awaits all triggers (10s timeout each) and file verifications sequentially with no overlap guard and no `lastProcessedMinute` cursor.<br>2) When a scheduled trigger conflicts with an active job, `triggerProjectBackup` (`backup-jobs.trigger.ts` `L128-L137`) throws `409` and no `rejected` job row is recorded—directly contradicting `docs/adr/0011-scheduler-architecture-and-concurrency.md` (`L15-L19`).<br>3) Backup scheduler writes no heartbeat and has no alerting channel (webhook/email/Slack) when backups fail or become overdue. | Long verifications can cause ticks to take > 60s (overlapping ticks or skipped minutes); concurrency conflicts leave no audit trail in the UI; silent scheduler death or overdue backups go unnoticed. | Add an in-flight tick lock + `lastProcessedMinute` catch-up window; decouple triggers from verifications (`Promise.allSettled` with bounded concurrency); record a `rejected` job row on scheduled trigger conflicts per ADR-0011; record scheduler heartbeats and add outbound failure/overdue notifications. |
| **7. SSRF Guard Bypass (IPv4-Mapped IPv6) vs. Self-Hosted LAN Blocking** | 1) In `apps/backend/src/platform/security/ssrf-guard.ts` (`L44-L50`), `new URL('http://[::ffff:127.0.0.1]:3000').hostname` normalizes to `[::ffff:7f00:1]`, which bypasses `stripIPv4Mapped` (`isIP('7f00:1') === 0`) and `isIPv6Blocked` (which also misses `::`).<br>2) `s3_endpoint` has no SSRF validation, and `local_path` allows any absolute container path (e.g. `/app/data`).<br>3) Conversely, `SSRF_GUARD_ENABLED=true` blocks all RFC1918/Docker IPs with no allowlist, blocking legitimate self-hosted client apps on the same LAN/Docker network. | SSRF guard can be bypassed via `[::ffff:7f00:1]` or `s3_endpoint`, while legitimate private-network client apps cannot be triggered without disabling `SSRF_GUARD_ENABLED` globally. | Parse hex IPv4-mapped IPv6 (`::ffff:xxxx:xxxx`) and `::` in `ssrf-guard.ts`; add `SSRF_ALLOWLIST` (CIDRs/hostnames) for self-hosted LAN/Docker networks; restrict `local_path` to a configured base dir (e.g. `/app/backups`). |
| **8. `BETTER_AUTH_SECRET` Rotation / Corruption Failure** | `decryptSecret` (`storage-targets.store.ts` `L22-L32`) catches decryption errors and silently returns the raw `iv:tag:ciphertext` string as the plaintext S3 secret, causing opaque S3 `403 SignatureDoesNotMatch` errors; meanwhile `triggerProjectBackup` (`backup-jobs.trigger.ts` `L140`) throws an unhandled `500` on `decrypt()`. | Secret rotation or mismatch breaks all triggers and S3 targets with confusing 500 / S3 auth errors and no key-rotation CLI. | Surface a clear operational error when secret decryption fails and provide a secret re-encryption CLI script. |

---

## 4. Performance, Database, & UI/UX Improvements

### Backend & Database
1. **Missing Index on `backup_jobs(project_id, triggered_at DESC)`:**
   - `apps/backend/src/db-init-service.ts` (`L190-L192`) only creates `idx_backup_jobs_app_triggered ON backup_jobs(app_id, triggered_at DESC)`. Because all current queries filter by `project_id`, `listBackupJobsForApp`, `getBackupSummariesByProjectIds`, `getDashboardStats`, and `scheduleVerification` perform full table scans.
2. **Unbounded Historical Queries in Summary & Job Listing Endpoints:**
   - `getBackupSummariesByProjectIds` (`apps/backend/src/modules/backup/jobs/backup-summary.store.ts` `L69-L91`) executes `SELECT project_id, status, triggered_at, completed_at FROM backup_jobs WHERE project_id IN (...) ORDER BY triggered_at DESC`—loading **every backup job in history** into Node memory on every load of `/projects` just to find the latest job and latest successful job per project. Replace with a SQL window function (`ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY triggered_at DESC)`) or correlated subqueries.
   - `listBackupJobsForApp` (`apps/backend/src/modules/backup/jobs/backup-jobs.store.ts` `L36-L60`) has no `LIMIT` / pagination and does not call `sweepExpiredJobs(projectId)` before returning (nor does `getDashboardStats` in `apps/backend/src/modules/backup/dashboard/backup-dashboard.store.ts` `L9-L31`).
3. **Synchronous Event-Loop Blocking in `getNextCronRun`:**
   - `getNextCronRun` (`apps/backend/src/modules/backup/jobs/backup-summary.domain.ts` `L49-L61`) steps minute-by-minute up to `527,040` iterations (`366 * 24 * 60`) synchronously on the main thread, called 3x per project on summary requests. Jump by matching month/day/hour fields instead of iterating minute-by-minute.
4. **Download Stream Leak on Client Disconnect:**
   - `apps/backend/src/modules/backup/jobs/backup-jobs.routes.ts` (`L226-L233`) uses `stream.pipe(res)` without `pipeline(stream, res)` or `res.on('close', () => stream.destroy())`. If a user cancels a large download mid-stream, the underlying file stream or S3 socket is not destroyed immediately. Also, `LocalStorageDriver.openStream` (`local-driver.ts` `L118-L129`) does not return `contentLength`, so local downloads lack a `Content-Length` header.

### Frontend UI/UX
1. **Unconfirmed Trigger Token Regeneration & Stale Project State in `ProjectBackupsTab`:**
   - Clicking **Regenerate Trigger Token** in `apps/frontend/src/features/project-hub/components/project-backups-tab.tsx` (`L91-L100`) immediately invalidates the active token without a confirmation dialog (unlike the unused `apps/frontend/src/features/backup/components/apps/regenerate-trigger-dialog.tsx`).
   - Saving `BackupConfigDialog` (`project-backups-tab.tsx` `L147-L153`) calls `loadAll()` in `apps/frontend/src/features/project-hub/hooks/use-project-backups.ts` (`L20-L33`), which reloads targets, keys, and jobs, **but never calls `router.invalidate()`**—leaving `project.url`, `project.defaultStorageTargetId`, `project.backupSchedule`, and `project.hasTriggerToken` stale in the parent route until a full page reload.
2. **Broken Global Backup Keys Route (`/_auth/backup-keys/`) vs. Unused `GlobalAppKeysPage`:**
   - `apps/frontend/src/routes/_auth/backup-keys/index.tsx` (`L40-L80`) renders a minimal table that omits the `Status` (`Active`/`Revoked`), `Last Used`, and `Created` columns, shows an active **Revoke** button even on already-revoked keys, and revokes keys on a single click without a `ConfirmDialog`—while the complete `GlobalAppKeysPage` component (`apps/frontend/src/features/backup/components/app-keys/global-app-keys-page.tsx`) in `features/backup` is unused.
3. **No Live Polling for Active Backup Jobs:**
   - When a backup is triggered in `ProjectBackupsTab`, the table stays static in `Triggered` / `In Progress` state unless the operator manually refreshes the page; adding a 3–5s poll while any job is in `triggered` or `in_progress` state would make job progress visible in real time.
4. **Dead Legacy `App` Code:**
   - Legacy `/api/apps/*` client functions and components (`apps-api.ts`, `apps-page.tsx`, `app-detail-page.tsx`, `app-modal.tsx`, and `apps/frontend/src/services/*-app*.ts`) reference non-existent `/api/apps` backend endpoints and should be cleaned up or migrated to `/api/projects`.

# Backup Feature Hardening

Status: ready-for-agent

## Problem Statement

An audit of MeeAtWork's Backup Monitoring feature identified four remaining high- and medium-severity security and reliability gaps:

1. **Over-privileged S3 credentials and weak storage isolation:** Projects backing up to an S3 Storage Target still receive raw, long-lived S3 access and secret keys. A compromised Project can read, overwrite, or delete backups belonging to other Projects sharing the same S3 Storage Target, bypassing the server-enforced job prefix.
2. **Incomplete integrity verification:** Backup Job completion still accepts `status: 'success'` without a `sha256` checksum, and S3 Backup File Verification only checks object size (`ContentLength`) rather than verifying the archive's SHA-256 digest.
3. **Missing CSRF protection on operator routes:** Cookie-authenticated mutating API endpoints (such as manually triggering a Backup File Verification, triggering or cancelling a Backup Job, or modifying Storage Targets) do not validate `Origin` or `Sec-Fetch-Site`, leaving browser sessions exposed to cross-site request forgery on simple requests.
4. **Lifecycle edge cases and non-idempotent result reporting:** Expired Backup Jobs can briefly be accepted between scheduler sweeps when starting or uploading, local backup uploads rely on lexical path checks without verifying `realpath` containment on the destination directory, and identical network retries of result reporting fail with `409 Conflict` instead of succeeding idempotently.

## Solution

Harden the Backup Monitoring feature and operator API boundary across four coordinated changes:

1. **S3 Presigned Upload Grants:** Retire raw credential delivery (`410 Gone`) and introduce a Backup Key-authenticated Upload Grant endpoint that issues short-lived, single-request presigned S3 `PUT` URLs scoped strictly to `<s3_path>/<project_id>/<job_id>/<file_name>`.
2. **End-to-End SHA-256 Verification:** Require `sha256` on all new successful Backup Job completions, and extend S3 Backup File Verification to validate SHA-256 (preferring S3 native `ChecksumSHA256` metadata and falling back to streaming `GetObject` hashing when the S3-compatible provider does not return it), while keeping historical `sha256 = NULL` jobs verifiable by existence and size.
3. **Stateless CSRF Guard:** Enforce `Origin` / `Sec-Fetch-Site` verification inside the operator session authentication middleware for all mutating HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) across all domains, without affecting Backup Key routes or requiring frontend changes.
4. **Lifecycle Sweeping, Local Upload `realpath`, and Idempotent Result Reporting:** Sweep expired Backup Jobs before status checks when transitioning to `in_progress` or accepting local uploads, enforce `realpath` containment on local upload directories, and return `200 OK` on identical retries of terminal Backup Job result reports.

## User Stories

1. As an Operator, I want raw S3 Storage Target credentials to never be exposed to Projects, so that a compromised Project cannot read, overwrite, or delete backups belonging to other Projects.
2. As an Operator, I want the legacy credential-fetch endpoint to return `410 Gone`, so that outdated integrations fail loudly with clear migration guidance instead of silently receiving raw secrets.
3. As a Project integration, I want to request an Upload Grant for my active Backup Job on an S3 Storage Target, so that I can upload my archive directly to S3 under my isolated `<project_id>/<job_id>/<file_name>` path without holding S3 keys.
4. As a Project integration, I want requesting an Upload Grant for a `triggered` Backup Job to automatically transition the job to `in_progress` with an initial lease, so that manager-triggered S3 backups work without an extra start call.
5. As a Project integration, I want to re-request a fresh Upload Grant while my Backup Job is still `in_progress`, so that I can recover from a transient upload error or expired URL before reporting completion.
6. As an Operator, I want every Upload Grant's expiration to be capped at the shorter of a configurable TTL (default 15 minutes) and the Backup Job's remaining lease time, so that signed upload URLs cannot outlive the job lease.
7. As a Project integration, I want to optionally supply `content_length`, `content_type`, and `sha256` when requesting an Upload Grant, so that S3 can enforce exact size and native SHA-256 integrity on upload when known ahead of time.
8. As an Operator, I want Upload Grant requests to validate `file_name` as a strict basename without path separators or traversal segments, so that a Project cannot escape its `<project_id>/<job_id>/` prefix.
9. As an Operator, I want Upload Grant requests to be rejected when the Backup Job belongs to another Project, references a non-S3 or inactive Storage Target, or has already expired or reached a terminal state, so that unauthorized or stale uploads are blocked.
10. As an Operator, I want `sha256` to be required whenever a Project reports a Backup Job as `success`, so that integrity verification cannot silently degrade to size-only checks.
11. As an Operator, I want Backup File Verification on S3 Storage Targets to verify the uploaded object's SHA-256 digest against the reported `sha256`, so that corrupted or tampered S3 backups are caught immediately and on scheduled checks.
12. As an Operator, I want S3 Backup File Verification to inspect S3's native `ChecksumSHA256` metadata first and fall back to streaming `GetObject` hashing when the S3-compatible provider does not return it, so that verification is fast where supported and works reliably across RustFS, MinIO, and other S3-compatible targets.
13. As an Operator, I want manual and scheduled Backup File Verification to continue verifying historical successful Backup Jobs that have no recorded `sha256` by existence and size, so that upgrading does not break verification of older backups.
14. As an Operator, I want all cookie-authenticated mutating API requests across the application to verify `Origin` against configured trusted origins (or `Sec-Fetch-Site: same-origin` when `Origin` is absent), so that malicious websites cannot forge state-changing requests using my browser session.
15. As an Operator, I want cookie-authenticated mutating requests that carry neither `Origin` nor `Sec-Fetch-Site` (or carry an untrusted origin) to be rejected with `403 Forbidden`, so that CSRF protection fails closed.
16. As a Project integration, I want Backup Key-authenticated endpoints to remain unaffected by browser CSRF header checks, so that headless server-to-server backup scripts continue working without sending browser headers.
17. As an Operator, I want expired Backup Jobs to be swept before status checks when transitioning a job to `in_progress` or accepting a local streaming upload, so that an expired job cannot be revived between scheduler ticks.
18. As an Operator, I want local streaming uploads to verify `realpath` containment of the destination directory within the Storage Target base path before writing, so that pre-existing symlinks cannot redirect uploads outside the target directory.
19. As a Project integration, I want identical retries of a Backup Job result report on an already-terminal job to return `200 OK` with the existing Backup Job record, so that transient network drops during completion reporting are safe to retry.
20. As an Operator, I want conflicting result reports on an already-terminal Backup Job (different status, file name, size, checksum, or error message) to still return `409 Conflict`, so that terminal job records remain immutable.
21. As a developer integrating a Project, I want the client integration documentation to clearly describe the Upload Grant flow, required `sha256` on success, and idempotent result-reporting retries, so that I can build a compliant client without guessing.

## Implementation Decisions

- **S3 Upload Grants (ADR-0018):**
  - Add `@aws-sdk/s3-request-presigner` to the backend package.
  - Retire `GET /api/storage-targets/:id/credentials` to return `410 Gone` with migration guidance pointing to the Upload Grant endpoint (for S3) and the streaming upload endpoint (for local).
  - Add `POST /api/backup-jobs/:id/upload-url` authenticated by Backup Key.
  - Request schema accepts `{ file_name, content_type?, content_length?, sha256? }`, enforcing strict basename validation on `file_name` and 64-character hex validation on optional `sha256`.
  - Handler sweeps expired jobs for the Project, verifies Backup Job ownership, ensures the job is `triggered` or `in_progress`, verifies the referenced Storage Target is active and of type `s3`, transitions `triggered` → `in_progress` with an initial lease if needed, and rejects if remaining lease time is exhausted.
  - Compute presigned URL TTL as `Math.min(config.backupPresignedUrlTtlSeconds, remainingLeaseSeconds)` with `BACKUP_PRESIGNED_URL_TTL_SECONDS` defaulting to `900`.
  - Build the S3 object key using the Storage Target's `s3_path` (if configured) plus `<project_id>/<job_id>/<file_name>`.
  - When `content_type`, `content_length`, or `sha256` are provided, bind `ContentType`, `ContentLength`, and/or `ChecksumSHA256` (base64-encoded SHA-256 digest) into the signed `PutObjectCommand` and return the matching headers in `required_headers` so the client sends exact signed headers.
  - Response shape: `{ upload_url, method: 'PUT', file_path, expires_at, required_headers }` where `file_path` is `<project_id>/<job_id>/<file_name>`.
  - Re-requesting an Upload Grant while the Backup Job is `in_progress` is permitted and issues a fresh signed URL bounded by the current remaining lease.
- **S3 SHA-256 Verification & Required `sha256`:**
  - Update the result-callback validation schema so `sha256` (64-character hex) is required whenever `status === 'success'`.
  - Update Backup File Verification so `computeSha256` is enabled for both `local` and `s3` Storage Targets whenever an expected `sha256` is present.
  - Update the S3 storage driver's `stat(filePath, options)` to pass `ChecksumMode: 'ENABLED'` on `HeadObjectCommand`. When `options.computeSha256` is true: if the response includes `ChecksumSHA256`, convert it from base64 to lowercase hex; otherwise, stream the object via `GetObjectCommand` through a SHA-256 hash stream and return `{ size, sha256 }`.
  - Keep `verifyBackupFile` backward-compatible for historical `success` Backup Jobs where `sha256` is `NULL` (verifying existence and size only).
- **Stateless CSRF Guard:**
  - Add an `Origin` / `Sec-Fetch-Site` check inside the shared `requireAuth` middleware for mutating HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`).
  - Trusted origins are derived from `config.corsOrigin` and `new URL(config.betterAuthUrl).origin`.
  - If `Origin` is present, it must exactly match a trusted origin. If `Origin` is absent, `Sec-Fetch-Site` must equal `same-origin`. Requests failing either rule (including requests with neither header) receive `403 Forbidden`.
  - The check runs only inside `requireAuth` (cookie-authenticated operator routes across all domains), leaving `requireBackupKey` and Better Auth's own `/api/auth/ba/*` endpoints untouched. No frontend changes are required.
- **Lifecycle Sweeping, Local Upload `realpath`, & Idempotent `/result`:**
  - Call `sweepExpiredJobs(projectId)` before status checks in `markInProgress()` and `streamLocalBackupUpload()`.
  - In `streamLocalBackupUpload()`, after creating `targetDir`, verify via `realpath()` that the resolved `targetDir` stays strictly within `realpath(target.local_path)` (throwing `403` on escape) before opening the write stream.
  - In `reportResult()`, when the Backup Job is already in a terminal state (`success`, `failed`, or `rejected`), compare the normalized incoming payload against the stored job record (`status`, `file_name`, `bytes_uploaded`, `sha256`, `error_message`). Return `200 OK` with the existing job if identical; otherwise throw `409 Conflict`.
- **Documentation:**
  - Update client integration documentation (`CLIENT.md`) to replace the `/credentials` step with `POST /api/backup-jobs/:id/upload-url`, document required `sha256` on `success`, and document idempotent `/result` retry behavior.
  - Domain glossary (`GLOSSARY.md` — **Upload Grant**) and architectural decision (`ADR-0018`) are already recorded.

## Testing Decisions

- **Testing philosophy:** Test only external behavior at the highest practical seam (HTTP requests/responses, persisted Backup Job and Backup File Verification records, real filesystem behavior, and real locally-signed presigned URLs), avoiding assertions on internal helper calls.
- **Primary seam:** Express HTTP API via `buildApp()` + `supertest` against the real SQLite test database and temporary directories for local targets.
  - Upload Grant route tests: verify real SigV4 URL generation (object key scoping, `X-Amz-Expires` bounded by TTL and remaining lease, optional `ContentLength`/`ChecksumSHA256` signature binding), `triggered` → `in_progress` transition, re-issuance while `in_progress`, and `400`/`403`/`404`/`409` error cases (expired job, wrong Project, non-S3 target, inactive target, invalid `file_name`).
  - Retired credentials route test: verify `GET /api/storage-targets/:id/credentials` returns `410 Gone`.
  - Result reporting & verification route tests: verify `400` when `sha256` is omitted on `status: 'success'`, end-to-end S3 SHA-256 verification (both native `ChecksumSHA256` and streaming fallback, plus mismatch failure), historical `sha256 = NULL` verification compatibility, `200 OK` on identical retries, and `409 Conflict` on conflicting retries.
  - Local upload route tests: verify expired jobs are rejected via sweeper and symlinked destination directories are rejected via `realpath` containment.
  - Auth/CSRF tests: verify `requireAuth` rejects mutating requests with missing or untrusted `Origin`/`Sec-Fetch-Site` (`403`), allows trusted `Origin` and `Sec-Fetch-Site: same-origin`, allows safe methods (`GET`/`HEAD`/`OPTIONS`), and does not affect `requireBackupKey` routes. Existing backend tests that send real cookies to mutating routes will be updated to include a trusted `Origin` header if needed.
- **External S3 network boundary:** Spy on `S3Client.prototype.send` (matching existing `s3-driver.test.ts` prior art) to simulate `HeadObjectCommand` and `GetObjectCommand` responses without a live S3 server.
- **Prior art:** Existing route and driver test suites (`backup-jobs-result.routes.test.ts`, `backup-jobs-upload.routes.test.ts`, `storage-targets-credentials.routes.test.ts`, `local-driver-realpath.test.ts`, `s3-driver.test.ts`, `auth-service.test.ts`).

## Out of Scope

- Multipart presigned S3 uploads (for archives > 5 GiB).
- Re-enabling SFTP Storage Targets (governed by ADR-0016).
- Trigger authentication upgrades (HMAC + timestamp, Trigger Token rotation overlap).
- Outbound Trigger retries or missed-schedule catch-up.
- SSRF DNS-rebinding IP pinning (accepted in ADR-0009) or agent/long-poll mode.
- Client-side backup encryption envelope and periodic automated restore tests.
- Removing the unused `callback_url` database column.

## Further Notes

- Related ADRs: [ADR-0008](../../docs/adr/0008-two-step-credential-flow.md), [ADR-0016](../../docs/adr/0016-disable-sftp-storage-targets.md), [ADR-0017](../../docs/adr/0017-job-bound-lifecycle-and-credentials.md), [ADR-0018](../../docs/adr/0018-s3-presigned-upload-grants.md).
- Frontend changes are not needed for any item in this spec.

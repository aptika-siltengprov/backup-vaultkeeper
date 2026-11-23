# S3 Multipart Upload Grants

Status: ready-for-agent

## Problem Statement

Single-request presigned `PUT` Upload Grants for S3 Storage Targets impose three hard operational limits on Projects running backups:

1. **5 GiB object ceiling:** S3 rejects single `PutObject` requests larger than 5 GiB, making it impossible to back up larger databases or archives to S3 Storage Targets since raw S3 credentials are retired.
2. **No streaming pipelines / 1× local disk overhead:** S3 requires an upfront `Content-Length` header on `PutObject`, so a Project cannot pipe `pg_dump | gzip | upload` directly to S3 and must buffer the entire compressed archive to local disk first.
3. **Non-resumable transfers:** If a single `PUT` fails partway through (e.g. at 90%), S3 discards the partial object and the Project must restart from byte 0 (and re-request a new Upload Grant if the default 15-minute URL TTL has elapsed).

Additionally, Backup File Verification for S3 Storage Targets currently falls back to downloading the entire object through the manager via `GetObject` whenever a linear SHA-256 checksum is not returned by `HeadObject`. For multi-gigabyte archives, streaming the full backup back through the 512 MB manager process on every completion report and scheduled verification is slow and fragile.

## Solution

Add an additive, stateful **Multipart Upload** flow for S3 Storage Targets alongside the existing single-request Upload Grant flow (as recorded in ADR-0019):

- Projects initiate a Backup Job-scoped **Multipart Upload** under their isolated job prefix, request short-lived per-part **Upload Grants** on demand (one part at a time for unknown-length streaming, or in batches for parallel/disk-backed uploads), upload parts directly to S3, and ask the manager to complete (or abort) the session before reporting completion to `/result`.
- The manager persists Multipart Upload state in SQLite, enforces at most one open Multipart Upload per Backup Job, and automatically performs best-effort cleanup of orphaned S3 multipart uploads when a job is cancelled, fails, or expires.
- Backup File Verification verifies multipart S3 objects in O(1) via `HeadObject` (`ContentLength` + recorded multipart `ETag`), avoiding full-object `GetObject` downloads through the manager.
- `CLIENT.md` documents the multipart workflow with a concrete `pg_dump | gzip` streaming example.

## User Stories

1. As a Project operator with databases larger than 5 GiB, I want to upload backup archives to an S3 Storage Target using a Multipart Upload, so that I am not blocked by S3's 5 GiB single-PUT object limit.
2. As a Project operator with constrained local disk space, I want to stream `pg_dump | gzip` directly into S3 one part at a time without declaring total size or part count up front, so that my client never needs 1× free local disk to stage the full archive.
3. As a Project operator on an unreliable network, I want to retry only the individual part that failed (re-signing its Upload Grant if expired), so that a failure at 90% does not force restarting the entire backup upload from byte 0.
4. As a Project operator running small backups under 5 GiB, I want the existing single-request Upload Grant endpoint to remain unchanged, so that lightweight backup scripts do not break or require multipart orchestration.
5. As a Project client, I want to initiate a Multipart Upload for an S3 Backup Job by providing `file_name` (and optional `content_type`), so that the manager creates the S3 multipart upload under my isolated job prefix without exposing S3 credentials.
6. As a Project client starting from a `triggered` Backup Job, I want initiating a Multipart Upload to transition the Backup Job to `in_progress` and start its lease automatically, so that I do not need a separate state-transition call.
7. As a Project client retrying an interrupted initiate request, I want re-initiating a Multipart Upload with the same `file_name` while one is already `open` to return the existing session idempotently, so that transient network retries do not fail or create duplicate uploads.
8. As a Project client, I want initiating a second Multipart Upload with a different `file_name` while another Multipart Upload is still `open` on the same Backup Job to be rejected with `409 Conflict`, so that I cannot accidentally leak orphaned S3 uploads on the same job.
9. As a Project client, I want invalid `file_name` values (path traversal, slashes, empty strings, `.` or `..`) to be rejected with `400 Bad Request`, so that backups can never escape their job-scoped prefix.
10. As a Project client streaming data of unknown length, I want to request a single part Upload Grant (`part_numbers: [n]`) right before uploading each buffered part, so that I only hold one part in memory at a time.
11. As a Project client uploading a known-size file with concurrency, I want to request up to 100 part Upload Grants in a single batch (`part_numbers: [1, 2, ...]`), so that I can upload parts in parallel with minimal round-trips to the manager.
12. As a Project client, I want invalid part numbers (outside `1..10000`, non-integers, empty arrays, duplicates, or more than 100 parts per request) to be rejected with `400 Bad Request`, so that invalid signing requests fail fast with clear errors.
13. As a Project client, I want each part Upload Grant's TTL to be capped at `min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)`, so that Upload Grants never outlive the Backup Job's active lease.
14. As a Project client whose part Upload Grant expires before a retry, I want to re-request an Upload Grant for the same part number while the Backup Job lease is active (renewed via heartbeats), so that long-running or retried uploads can finish cleanly.
15. As a Project client, I want to finalize a Multipart Upload by submitting the uploaded `{ part_number, etag }` list to the manager's complete endpoint, so that S3 assembles the object and the manager records the authoritative `file_path`, `etag`, and `bytes_uploaded`.
16. As a Project client, I want completing a Multipart Upload with an empty parts list, duplicate part numbers, or missing/empty ETags to be rejected with `400 Bad Request`, so that malformed completion requests fail before calling S3.
17. As a Project client, I want the complete endpoint to remain decoupled from reporting job completion (`/result`), so that I can report `duration_seconds` and optional `sha256` through the same unified `/result` contract used by local uploads.
18. As a Project client that encounters a local dump or compression error mid-stream, I want an explicit abort endpoint to cancel my open Multipart Upload, so that S3 immediately discards partial parts and stops billing for them.
19. As a Project client, I want aborting an already-aborted Multipart Upload to be idempotent (or cleanly handled without erroring on already-cleaned state) while aborting a `completed` Multipart Upload is rejected with `409 Conflict`, so that cleanup logic is safe to retry.
20. As an Owner, I want the manager to automatically attempt best-effort S3 `AbortMultipartUpload` whenever a Backup Job with an open Multipart Upload is cancelled, reports `failed`, or is swept on lease expiry, so that crashed or abandoned jobs do not leave billable orphaned parts in S3.
21. As an Owner, I want an S3 outage during best-effort orphan abort to be logged as a warning without blocking the Backup Job's transition to `failed` or `rejected`, so that job lifecycle state never gets stuck on transient S3 errors.
22. As an Owner, I want Backup Keys to be strictly scoped so that a Project cannot initiate, sign parts for, complete, or abort a Multipart Upload belonging to another Project's Backup Job (`403 Forbidden`), so that multi-project isolation is preserved.
23. As an Owner, I want Multipart Upload endpoints to reject non-S3 Storage Targets (`400 Bad Request`), inactive/soft-deleted Storage Targets (`403 Forbidden`), missing jobs or uploads (`404 Not Found`), and terminal or lease-expired Backup Jobs (`409 Conflict`), so that authorization and lifecycle invariants match single-PUT Upload Grants.
24. As a Project client completing a multipart S3 backup, I want `sha256` to be optional when reporting `status: 'success'` to `/result`, so that I am not forced to compute a full-file SHA-256 when S3 multipart integrity is already verified by part ETags.
25. As a Project client that does compute a linear `sha256` while streaming, I want `/result` to accept and store that `sha256` as metadata without causing Backup File Verification to download the entire multi-GB object from S3.
26. As an Owner, I want Backup File Verification (both automatic on `/result` and subsequent manual or scheduled checks) for multipart S3 backups to verify object existence, `ContentLength`, and S3 `ETag` in O(1) via `HeadObject` without calling `GetObject`, so that verifying large backups is fast and does not exhaust backend memory or bandwidth.
27. As an Owner, I want Backup File Verification for single-PUT S3 backups and local backups to retain their existing size and `sha256` verification behavior unchanged, so that there is no regression in existing integrity guarantees.
28. As an Owner, I want a mismatch in `ContentLength` or `ETag` during multipart Backup File Verification to mark the verification (and `/result` job status) as `failed` with a clear diagnostic message, so that corrupted or tampered artifacts are caught immediately.
29. As a Project developer integrating a new service, I want clear documentation and a working `pg_dump | gzip` streaming example in `CLIENT.md`, so that I can adopt multipart streaming backups without guessing the protocol details.

## Implementation Decisions

- **Additive vertical slice inside the Backup module:** Build Multipart Upload validation schemas, SQLite persistence store, and S3 orchestration service alongside the existing single-PUT Upload Grant service inside the backup jobs domain, leaving the existing single-PUT endpoint untouched.
- **Database schema (append-only migration):**
  - Add a `backup_job_multipart_uploads` table storing: an opaque manager-generated upload ID (`id`), `backup_job_id`, `s3_upload_id`, `file_name`, `file_path` (job-relative canonical path), `object_key` (full S3 key including optional `s3_path` prefix), `status` (`open` | `completed` | `aborted`), `etag` (nullable, populated on completion), `bytes_uploaded` (nullable, populated on completion), `created_at`, `updated_at`, `completed_at`, and `aborted_at`.
  - Enforce at most one `open` Multipart Upload per Backup Job via a partial unique index on `(backup_job_id) WHERE status = 'open'`.
  - Optionally persist `storage_etag` on `backup_jobs` (or resolve the completed Multipart Upload's `etag` by `backup_job_id` + `file_path` during verification) so both `/result` and subsequent manual/scheduled Backup File Verification checks have direct access to the expected `ETag`.
- **HTTP API contract (all authenticated by Backup Key):**
  - `POST /api/backup-jobs/:id/multipart-uploads`: Body `{ file_name, content_type? }`. Validates job ownership, active S3 target, non-terminal/non-expired job state, and transitions `triggered` → `in_progress` with lease. If an `open` Multipart Upload already exists for the job with the same `file_name`, returns it idempotently (`200 OK`); if with a different `file_name`, returns `409 Conflict`. Otherwise calls S3 `CreateMultipartUpload`, persists the `open` record, and returns `201 Created` with `{ upload_id, file_path, status }`.
  - `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts`: Body `{ part_numbers: number[] }` (1–100 unique integers in `1..10000`). Verifies the Multipart Upload belongs to the job and is `open`, checks active lease, computes `ttlSeconds = min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remainingLeaseSeconds)`, and signs an `UploadPartCommand` bound to `(Bucket, Key, UploadId, PartNumber)` for each requested part. Returns `200 OK` with `{ upload_id, expires_at, parts: [{ part_number, upload_url, method: 'PUT' }] }`.
  - `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete`: Body `{ parts: [{ part_number, etag }] }` (non-empty, unique part numbers, sorted ascending by `part_number` before sending to S3). Calls S3 `CompleteMultipartUpload`, fetches authoritative object size via `HeadObject` (or S3 response metadata), normalizes and stores the returned `ETag` and `bytes_uploaded`, marks the session `completed`, and returns `200 OK` with `{ upload_id, file_path, etag, bytes_uploaded }`.
  - `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/abort`: If `open`, calls S3 `AbortMultipartUpload` and marks `aborted`; if already `aborted`, returns `200 OK` idempotently; if `completed`, returns `409 Conflict`.
- **Lifecycle & orphan cleanup hooks:**
  - Expose a best-effort `abortOpenMultipartUploadForJob` helper invoked when a Backup Job is cancelled, reports `status: 'failed'` to `/result`, or is swept as expired.
  - Because `sweepExpiredJobs` is synchronous in SQLite, either collect newly expired job IDs and trigger best-effort async cleanup (fire-and-forget with structured warning logs on failure) or clean up open uploads when expired jobs are swept, ensuring S3 failures never block or roll back job state transitions.
- **`/result` & O(1) `HeadObject` verification:**
  - In `resultCallbackSchema` / `reportResult`, keep `sha256` required for single-PUT S3 and `local` `success` reports, but allow `sha256` to be optional when the Backup Job has a `completed` Multipart Upload matching the reported `file_name`.
  - Extend the storage driver `FileStats` contract with an optional normalized `etag` string (stripping surrounding HTTP quotes if present).
  - In the S3 storage driver's `stat()`, always return `size` and normalized `etag` from `HeadObject`. When verifying a multipart Backup Job (where an expected `etag` is present), call `stat()` with `computeSha256: false` so `GetObject` is never invoked, and verify both `size === expectedBytes` and normalized `etag === expectedEtag`.
  - Single-PUT S3 jobs (no multipart `etag`) and `local` jobs continue using the existing `sha256` verification path unchanged.
- **Client documentation:** Update `CLIENT.md` with a new S3 Multipart Upload section detailing all 4 endpoints, lease heartbeats during long uploads, retry semantics, and a concise `pg_dump | gzip` streaming example.

## Testing Decisions

- **Testing philosophy:** Test external behavior and contracts (HTTP status codes, response payloads, real SigV4 URL parameters, SQLite state transitions, and S3 command invocations), never internal helper implementation details.
- **Primary seam (HTTP integration via `supertest` + `buildApp()` + real SQLite DB, spying only on `S3Client.prototype.send`):**
  - Follows the established prior art of the existing backup job upload-url and result route test suites.
  - Real `@aws-sdk/s3-request-presigner` (`getSignedUrl`) runs unmocked so generated part Upload Grants are verified for real SigV4 query parameters (`X-Amz-Algorithm`, `X-Amz-Expires` clamped to remaining lease, `partNumber`, `uploadId`, and job-scoped object key prefix).
  - Covers:
    - Full happy path: initiate (`triggered` → `in_progress`) → sign parts (single & batch) → complete → `/result` (without `sha256`, verifying O(1) `HeadObject` check and asserting `GetObjectCommand` is **not** called).
    - `/result` with optional `sha256` on a multipart job (stored as metadata, still no `GetObjectCommand` call).
    - `/result` verification failure on `ContentLength` mismatch or `ETag` mismatch.
    - Manual `Backup File Verification` on a completed multipart job using O(1) `HeadObject` `ETag` check.
    - Idempotent re-initiate for same `file_name`, `409` on second open upload with different `file_name`, part re-signing on retry, explicit abort & idempotent re-abort, `409` abort on completed upload.
    - Validation & authorization guards: traversal `file_name` (`400`), invalid `part_numbers` (`400`), cross-project access (`403`), inactive target (`403`), local target (`400`), missing job/upload (`404`), terminal/expired job (`409`).
    - Orphan cleanup: `cancel`, `failed` `/result`, and lease-expiry sweep triggering best-effort `AbortMultipartUploadCommand`, including resilience when S3 rejects the abort.
- **Secondary seam (`S3StorageDriver.stat()` unit tests with `S3Client.prototype.send` spy):**
  - Follows the established prior art of the existing S3 driver test suite.
  - Verifies `HeadObjectCommand` returns normalized `etag` alongside `size`, and that `computeSha256: false` never invokes `GetObjectCommand`.

## Out of Scope

- Frontend UI changes (the existing Backup Jobs table and verification views already display job status, file size, and verification results without changes).
- S3 composite `ChecksumSHA256` (`ChecksumAlgorithm: SHA256`) enforcement on multipart parts or completion (explicitly rejected in ADR-0019 for cross-provider S3 compatibility).
- Manager-proxied S3 streaming (`PUT /api/backup-jobs/:id/upload` remains local-only).
- Automatic S3 bucket lifecycle policy provisioning (operators may still configure bucket abort-incomplete-multipart rules as defense-in-depth).
- Building or shipping a standalone CLI/SDK binary for client projects (documentation and a reference streaming example in `CLIENT.md` are in scope).

## Further Notes

- Canonical domain terms (**Upload Grant**, **Multipart Upload**, **Backup Job**, **Storage Target**, **Backup Key**, **Backup File Verification**) are defined in `GLOSSARY.md`.
- Architectural rationale and rejected alternatives are recorded in `docs/adr/0019-s3-multipart-upload-grants.md` (extending `docs/adr/0018-s3-presigned-upload-grants.md`).
- S3 requires every part except the final part to be at least 5 MiB (`5,242,880` bytes); this should be called out clearly in `CLIENT.md` so streaming clients buffer at least 5 MiB (e.g. 8–64 MiB) per part.

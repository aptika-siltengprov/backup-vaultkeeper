# 02: Multipart O(1) verification, orphan cleanup, and client streaming docs

**What to build:** Complete the end-to-end S3 Multipart Upload experience by verifying multipart S3 backups in O(1) via `HeadObject` (`ContentLength` + `ETag`) with optional `sha256` on `/result`, automatically aborting orphaned open Multipart Uploads on job cancellation, failure, or lease expiry, and documenting the multipart streaming workflow for Project developers.

**Blocked by:** 01 (S3 Multipart Upload lifecycle).

**Status:** ready-for-agent

- [x] Reporting `status: 'success'` to `POST /api/backup-jobs/:id/result` allows `sha256` to be omitted when the Backup Job has a `completed` Multipart Upload matching `file_name`, while keeping `sha256` mandatory for single-PUT S3 and local Backup Jobs.
- [x] When a Project supplies an optional `sha256` on `/result` for a multipart S3 Backup Job, it is stored as metadata without triggering a full-object `GetObject` download during verification.
- [x] The S3 storage driver `stat()` returns normalized `etag` alongside `size` from `HeadObject`, and never invokes `GetObject` when `computeSha256` is false.
- [x] Both automatic `/result` verification and subsequent manual/scheduled Backup File Verification verify multipart S3 objects in O(1) via `HeadObject` (`ContentLength === bytes_uploaded` and normalized `ETag` match), failing verification with a clear diagnostic message on size or ETag mismatch; single-PUT S3 and local verification behavior remain unchanged.
- [x] Cancelling a Backup Job, reporting `status: 'failed'` to `/result`, or sweeping an expired job lease triggers best-effort S3 `AbortMultipartUpload` for any `open` Multipart Upload on that job and marks it `aborted`; S3 errors during cleanup are logged as warnings and never block or roll back the job state transition.
- [x] HTTP integration tests and S3 driver unit tests verify O(1) `HeadObject` verification (asserting `GetObjectCommand` is never called), size/ETag mismatch failures, optional `sha256` handling, and best-effort orphan abort on cancel, failure, and lease-expiry sweep (including S3 abort failure resilience).
- [x] Client integration documentation covers all four Multipart Upload endpoints, S3's 5 MiB minimum part size, lease heartbeats, per-part retries, explicit abort, optional `sha256` on `/result`, and a working `pg_dump | gzip` streaming example.

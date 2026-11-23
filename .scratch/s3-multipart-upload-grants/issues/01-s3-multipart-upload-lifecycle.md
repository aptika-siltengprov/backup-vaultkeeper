# 01: S3 Multipart Upload lifecycle (initiate, sign parts, complete, abort)

**What to build:** Enable Projects to upload >5 GiB, unknown-length streaming, and per-part resumable backups directly to S3 Storage Targets through a stateful, Backup Job-scoped Multipart Upload lifecycle (`initiate` → `sign parts` → `complete` / `abort`) persisted in SQLite, while keeping existing single-request Upload Grants unchanged.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Append-only schema migration adds persistent Multipart Upload state per Backup Job with at most one `open` Multipart Upload enforced per job.
- [ ] `POST /api/backup-jobs/:id/multipart-uploads` validates Backup Key auth, job ownership, active S3 Storage Target, non-terminal/non-expired job state, and basename `file_name`; transitions `triggered` jobs to `in_progress` with lease; creates an S3 multipart upload under the job-scoped prefix; returns `201 Created` with `{ upload_id, file_path, status }`; returns `200 OK` idempotently when re-initiated with the same `file_name` while `open`; and rejects a second `open` upload with a different `file_name` (`409 Conflict`).
- [ ] `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts` accepts `part_numbers` (1–100 unique integers in `1..10000`), verifies the Multipart Upload belongs to the job and is `open` with an active lease, signs S3 `UploadPart` Upload Grants bound to `(Bucket, Key, UploadId, PartNumber)` with TTL `min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)`, and allows re-signing any part number on retry while the lease is active.
- [ ] `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete` validates non-empty unique `{ part_number, etag }` entries, sorts parts ascending, calls S3 `CompleteMultipartUpload`, fetches/records authoritative `bytes_uploaded` and normalized `etag`, marks the Multipart Upload `completed`, and returns `200 OK` with `{ upload_id, file_path, etag, bytes_uploaded }` without mutating Backup Job terminal status.
- [ ] `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/abort` calls S3 `AbortMultipartUpload` and marks `open` sessions `aborted` (`200 OK`), treats already-`aborted` sessions idempotently (`200 OK`), and rejects `completed` sessions (`409 Conflict`).
- [ ] Authorization, validation, and lifecycle error guards return the expected status codes (`400` invalid `file_name` / `part_numbers` / `parts` / non-S3 target, `403` cross-project or inactive target, `404` missing job or upload, `409` terminal or lease-expired job).
- [ ] HTTP integration tests (via `supertest` + real SQLite DB + real SigV4 presigner + `S3Client.prototype.send` spy) verify the full lifecycle, SigV4 URL parameters, TTL clamping, idempotency, and all error paths.

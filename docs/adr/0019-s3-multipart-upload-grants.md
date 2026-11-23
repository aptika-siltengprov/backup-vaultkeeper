# 0019: S3 Multipart Upload Grants

- **Status:** Accepted
- **Date:** 2026-11-23
- **Extends:** [ADR-0018](0018-s3-presigned-upload-grants.md)

## Context

Single-request presigned `PUT` Upload Grants ([ADR-0018](0018-s3-presigned-upload-grants.md)) impose three hard constraints on S3 Storage Targets: S3 caps single `PutObject` requests at 5 GiB, S3 requires an upfront `Content-Length` (preventing streaming pipelines like `pg_dump | gzip | upload` without 1× local disk buffering), and any transfer failure restarts from byte 0. Additionally, verifying >5 GiB objects via `GetObject` streaming through the 512 MB backend container is slow and fragile.

## Decision

1. **Additive Multipart Upload flow:** Keep `POST /api/backup-jobs/:id/upload-url` intact for small archives and add stateful Multipart Upload endpoints under `/api/backup-jobs/:id/multipart-uploads` (authenticated by Backup Key):
   - `POST /api/backup-jobs/:id/multipart-uploads` — initiate an S3 multipart upload (`file_name`, optional `content_type`), transitioning `triggered` → `in_progress` if needed; idempotent for the same `file_name` while open.
   - `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts` — issue presigned `UploadPart` Upload Grants for `part_numbers` (1–100 integers in `1..10000`), expiring at `min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)` and re-signable on retry. No upfront `total_parts` or `content_length` is required, enabling true unknown-length streaming.
   - `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete` — finalize S3 `CompleteMultipartUpload` with client-reported `{ part_number, etag }[]`, persist the assembled S3 `ETag`, and return `{ file_path, etag, bytes_uploaded }`. Kept decoupled from `POST /api/backup-jobs/:id/result` (matching `local` `/upload` → `/result`).
   - `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/abort` — abort the open S3 multipart upload.
2. **Server-side state & orphan cleanup:** Persist Multipart Upload sessions in SQLite with at most one open Multipart Upload per Backup Job. Trigger best-effort `AbortMultipartUpload` when a job with an open upload is cancelled, reports `failed`, or is swept on lease expiry (logging S3 errors without blocking state transitions).
3. **O(1) `HeadObject` verification for multipart objects:** Verify multipart S3 objects via `HeadObject` (`ContentLength` + recorded multipart `ETag`) rather than streaming the entire object through the manager via `GetObject`. `sha256` on `/result` is optional for multipart Backup Jobs (stored as informational metadata if provided).

## Considered Options

- **Manager-proxied S3 streaming (`PUT /api/backup-jobs/:id/upload`):** Simpler `curl -T -` client, but routes multi-GB backup traffic through Nginx and the 512 MB backend container and provides no per-part resumability.
- **S3 composite `ChecksumSHA256` verification:** Requires `ChecksumAlgorithm: SHA256` multipart support across all S3-compatible providers (RustFS, MinIO, R2, B2) and forces clients to compute S3's composite hash format.

## Consequences

- Projects can stream unknown-length backups (`pg_dump | gzip`) in O(part size) memory, upload archives >5 GiB (up to S3's 5 TiB limit), and retry individual failed parts without restarting from byte 0.
- Raw S3 credentials remain isolated in the manager; per-job prefix and upload-ID scoping are enforced server-side.
- `Backup File Verification` for multipart S3 objects runs in O(1) via `HeadObject` (`ContentLength` + `ETag`) with zero backend data-plane download.
- Clients using multipart uploads must implement the 4-step initiate → sign/upload parts → complete → `/result` flow (documented in `CLIENT.md`).

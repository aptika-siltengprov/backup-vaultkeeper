# 02: Issue S3 presigned Upload Grants and retire /credentials

**What to build:** Replace raw S3 credential delivery with short-lived, Backup Job-scoped **Upload Grants** (`POST /api/backup-jobs/:id/upload-url`) that issue single-request presigned S3 `PUT` URLs restricted strictly to `<s3_path>/<project_id>/<job_id>/<file_name>`, retire `GET /api/storage-targets/:id/credentials` with `410 Gone`, and update client integration documentation to match ADR-0018.

**Blocked by:** 01 (Sweep expired Backup Jobs on start/upload, enforce local upload realpath, and make /result idempotent).

**Status:** ready-for-agent

- [ ] `GET /api/storage-targets/:id/credentials` returns `410 Gone` with migration guidance directing clients to `POST /api/backup-jobs/:id/upload-url` (for S3) and `PUT /api/backup-jobs/:id/upload` (for local).
- [ ] `POST /api/backup-jobs/:id/upload-url` (authenticated via Backup Key) accepts `{ file_name, content_type?, content_length?, sha256? }`, validates `file_name` as a strict basename without separators or traversal segments, and validates optional `sha256` as a 64-character hex string.
- [ ] Requesting an Upload Grant sweeps expired jobs, verifies Backup Job ownership and active S3 Storage Target status, transitions a `triggered` job to `in_progress` with an initial lease, and allows re-issuance while the job remains `in_progress`.
- [ ] The endpoint rejects requests for expired or terminal Backup Jobs (`409`), jobs belonging to another Project (`403`/`404`), non-S3 or inactive Storage Targets (`400`/`403`), or exhausted leases.
- [ ] Presigned `PUT` URLs target `<s3_path>/<project_id>/<job_id>/<file_name>` and expire at `min(BACKUP_PRESIGNED_URL_TTL_SECONDS [default 900], remaining lease seconds)`.
- [ ] When `content_type`, `content_length`, or `sha256` are provided, they are bound into the signed `PutObject` request (with `sha256` encoded as base64 `ChecksumSHA256`) and echoed in `required_headers` in the response `{ upload_url, method: 'PUT', file_path, expires_at, required_headers }`.
- [ ] Client integration documentation is updated to use the Upload Grant flow instead of `/credentials`.
- [ ] End-to-end HTTP route tests verify `410 Gone` on `/credentials` and real locally-signed SigV4 Upload Grants (object key scoping, TTL cap, optional header binding, re-issuance, and error cases).

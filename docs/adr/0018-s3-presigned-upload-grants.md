# 0018: S3 Presigned Upload Grants

- **Status:** Accepted
- **Date:** 2026-11-19
- **Supersedes (in part):** [ADR-0008](0008-two-step-credential-flow.md), [ADR-0017](0017-job-bound-lifecycle-and-credentials.md) (credential-fetch section)

## Context

Even after binding `GET /api/storage-targets/:id/credentials` to an active Backup Job (ADR-0017), the endpoint still returned raw, long-lived S3 access and secret keys. Any compromised Project could read, overwrite, or delete backups belonging to other Projects sharing the same S3 Storage Target.

## Decision

1. **Retire `/credentials`:** `GET /api/storage-targets/:id/credentials` returns `410 Gone`.
2. **Issue job-scoped Upload Grants:** Add `POST /api/backup-jobs/:id/upload-url` (authenticated by Backup Key) to issue a short-lived, single-request presigned S3 `PUT` URL scoped strictly to `<s3_path>/<project_id>/<job_id>/<file_name>`, expiring at `min(BACKUP_PRESIGNED_URL_TTL_SECONDS [default 900s], remaining job lease)`, and re-issuable while the Backup Job is `in_progress`. Optional `content_length` and `sha256` inputs are bound into the signed request when provided.

## Considered Options

- **Multipart presigned uploads:** Supports archives larger than S3's 5 GiB single-PUT limit, but adds init/part-sign/complete endpoints and client complexity not needed for current archive sizes.
- **Manager-proxied streaming upload (`PUT /api/backup-jobs/:id/upload` for S3):** Hides the S3 endpoint entirely, but routes all backup bandwidth through the manager process.

## Consequences

- Raw S3 credentials never leave the manager; per-Project and per-job prefix isolation is enforced by S3 signature validation rather than client honesty.
- Single-PUT uploads are bounded by S3's 5 GiB object limit; multipart presigned uploads can be added later as an additive flow if larger archives are needed.
- Client integrations must migrate from `GET /api/storage-targets/:id/credentials` to `POST /api/backup-jobs/:id/upload-url` (updated in `CLIENT.md`).

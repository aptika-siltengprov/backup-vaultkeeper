# Transient Backup File Verification Resilience

Status: ready-for-agent

## Problem Statement

When a Project reports Backup Job completion with `status: "success"`, the monitoring system runs a Backup File Verification check against the associated Storage Target before confirming the job as `success`. Currently, any exception thrown while querying the Storage Target is caught indiscriminately and treated as a definitive verification failure:

1. **Transient storage blips cause permanent false failures:** If an S3 Storage Target returns a `5xx` error, `429` throttling, or experiences a brief network/socket blip during `HeadObject` or the fallback `GetObject` SHA-256 stream (or if a Local Storage Target's base volume is temporarily unmounted), the monitoring system records a `failed` Backup File Verification row, permanently marks the Backup Job `failed`, and returns `200 OK` (`{ status: "failed" }`). The backup archive on the Storage Target is intact, but the Backup Job is permanently recorded as failed.
2. **Client retries are blocked with `409 Conflict`:** Because the Backup Job is immediately transitioned to `failed` (with the transient error stored in `error_message`), any subsequent client retry of the completion report with `status: "success"` fails the terminal idempotency check (`job.status === data.status`) and is rejected with `409 Conflict` instead of re-running verification.
3. **Post-completion checks cannot recover the job and can log false verification failures:** Because manual operator verification only permits Backup Jobs in `success` status, an operator cannot re-verify a falsely failed job. Moreover, if a transient storage blip occurs during a manual or scheduled post-completion Backup File Verification on an already-`success` Backup Job, a false `failed` row is permanently appended to the job's verification history (and scheduled verification unnecessarily cascades to older jobs).

## Solution

Separate **definitive artifact verification failures** from **transient or storage infrastructure errors** across storage drivers, Backup File Verification, and Backup Job result reporting:

1. **Strict Artifact Failure Classification:** Permanently mark a Backup Job `failed` (and record a `failed` Backup File Verification row) **only** when the Storage Target positively proves the uploaded artifact is invalid — specifically when the artifact file/object does not exist (`NotFound`/`NoSuchKey` on the S3 object key, or `ENOENT`/`ENOTDIR` on the local artifact path after confirming the Storage Target's base directory exists), when the stored file size mismatches `bytes_uploaded`, or when the stored SHA-256 digest mismatches `sha256`.
2. **Bounded In-Request S3 Retries:** Absorb brief network blips, throttling, and `5xx` errors inside the S3 storage driver's file-inspection operation by retrying transient failures up to 3 total attempts with short backoff (covering both `HeadObject` and the `GetObject` stream fallback), while failing fast without retry on definitive `404` (`NotFound`/`NoSuchKey`) or non-retryable configuration errors (`NoSuchBucket`, `403`).
3. **Non-Destructive `503 Service Unavailable` on Persistent Storage Errors:** When a storage or network error persists after driver retries (or when a Storage Target's bucket or local base directory is missing/unreachable), abort Backup File Verification with `503 Service Unavailable` **without** inserting a false `failed` verification record. During completion reporting, keep the Backup Job in `in_progress`, refresh its job lease (treating the completion report attempt as an implicit heartbeat bounded by the maximum runtime cap), and return `503 Service Unavailable` so the Project integration can retry completion reporting until verification succeeds.

## User Stories

1. As an Operator, I want a Backup Job to be marked `failed` during completion verification only when the uploaded file is genuinely missing, truncated, or corrupted, so that transient S3 or network blips never produce false backup failures.
2. As a Project integration, I want brief S3 `5xx`, throttling (`429`/`SlowDown`), or socket blips during completion verification to be absorbed automatically by bounded in-request retries, so that sub-second glitches succeed in a single completion call.
3. As a Project integration, I want `GetObject` mid-stream socket drops during S3 SHA-256 fallback verification to also be retried up to the 3-attempt budget, so that streaming hash checks on S3-compatible targets without native `ChecksumSHA256` metadata are resilient to connection resets.
4. As an Operator, I want S3 file inspection to fail fast without retrying when the object key genuinely returns `NotFound` or `NoSuchKey`, so that missing backup archives are reported immediately without unnecessary latency.
5. As a Project integration, I want the completion-reporting endpoint to return `503 Service Unavailable` and leave my Backup Job in `in_progress` when the Storage Target remains unreachable after in-request retries, so that I know completion was not finalized and can retry the request.
6. As a Project integration, I want a completion-reporting attempt that aborts with `503 Service Unavailable` to automatically refresh my Backup Job's lease (up to the hard runtime cap), so that a long upload finishing near the end of its lease is not swept as `Job lease expired` while I wait to retry `/result`.
7. As a Project integration, I want a completion-reporting attempt on a `triggered` Backup Job (within the 30-second startup window) that hits a transient verification error to still transition the job to `in_progress` with an active lease before returning `503 Service Unavailable`, so that the job does not expire under the 30-second startup timeout before my retry arrives.
8. As a Project integration, I want retrying my identical `status: "success"` completion report after a `503 Service Unavailable` response to re-run Backup File Verification and transition the Backup Job to `success` (`200 OK`) once the Storage Target recovers, so that valid backups always settle into `success`.
9. As an Operator, I want failed transient verification attempts to not insert `failed` rows into a Backup Job's Backup File Verification history, so that verification logs only reflect genuine findings about the backup artifact rather than noisy network blips.
10. As an Operator, I want an S3 `NoSuchBucket` error (even though it carries HTTP `404`) to be treated as a Storage Target infrastructure error (`503 Service Unavailable`) rather than a missing backup artifact, so that a misconfigured bucket name does not falsely blame the uploaded backup file.
11. As an Operator, I want a missing or unmounted Local Storage Target base directory to be treated as a Storage Target infrastructure error (`503 Service Unavailable`) rather than a missing backup artifact, so that a dropped NFS mount or volume does not permanently fail in-flight Backup Jobs.
12. As an Operator, I want a missing backup file inside an existing, accessible Local Storage Target base directory (`ENOENT` or `ENOTDIR` on the artifact path) to still be treated as a definitive verification failure that marks the Backup Job `failed`, so that unreported upload failures on local targets are caught.
13. As an Operator, I want manual post-completion Backup File Verification to return `503 Service Unavailable` without recording a false `failed` verification row when the Storage Target experiences a transient or infrastructure error, so that my job's verification history is not polluted when storage is temporarily unreachable.
14. As an Operator, I want automatic Backup File Verification on a Verification Schedule to log a warning and stop without recording a false `failed` verification row or cascading to older Backup Jobs when the Storage Target experiences a transient or infrastructure error, so that temporary storage outages do not generate false verification failures across multiple historical jobs.
15. As a developer integrating a Project, I want the client integration guide to document `503 Service Unavailable` on the completion-reporting endpoint and advise retrying with backoff on `503` or network errors, so that client implementations handle transient verification errors properly.

## Implementation Decisions

- **Error Classification Contract Between Storage Drivers and Verification:**
  - Introduce a clear distinction between a **definitive missing-artifact error** (the Storage Target is healthy and reachable, and positively confirms the artifact path does not exist) and **transient / storage infrastructure errors** (network timeouts, connection resets, DNS errors, S3 `5xx`, S3 `429`/`SlowDown`, S3 `NoSuchBucket`, S3 `403`, missing/unmounted Local Storage Target base path, filesystem I/O errors, or disabled Storage Target type).
  - Definitive artifact verification failures consist strictly of:
    1. Missing artifact on a healthy Storage Target (`NotFound`, `NoSuchKey`, or HTTP `404` other than `NoSuchBucket` on S3; `ENOENT` or `ENOTDIR` on the artifact path when the Local Storage Target's base directory exists; `SSH_FX_NO_SUCH_FILE` / code `2` on SFTP).
    2. Path validation failure on the job's recorded `file_path` (missing `file_path` or path traversal/escape).
    3. Size mismatch between the stored file size and `bytes_uploaded`.
    4. SHA-256 digest mismatch between the stored file and `sha256`.
  - All other storage or target errors during file inspection are classified as storage infrastructure/unavailable errors and surface as `503 Service Unavailable`.
- **Bounded In-Request Retries in S3 File Inspection:**
  - Inside the S3 storage driver's `stat` method, execute up to 3 total attempts (initial attempt + up to 2 retries with short backoff) across the entire `stat` operation (both `HeadObjectCommand` and the `GetObjectCommand` stream hashing fallback).
  - Only retry transient errors: HTTP `5xx`, HTTP `429`, `SlowDown`, `RequestTimeout`, `RequestTimeoutException`, `ThrottlingException`, `InternalError`, `ServiceUnavailable`, and network/socket/stream errors (`ECONNRESET`, `ETIMEDOUT`, `ECONNREFUSED`, `EPIPE`, `ENOTFOUND`, `EAI_AGAIN`, `TimeoutError`, `NetworkingError`, or stream errors during `GetObject` hashing).
  - Do not retry when `HeadObject` or `GetObject` throws a definitive missing-object error (`NotFound`, `NoSuchKey`, or `404`) or a non-retryable client/configuration error (`NoSuchBucket`, `Forbidden`, `AccessDenied`, `403`, `400`).
- **Local Storage Driver Base Path vs. Artifact Path Distinction:**
  - In the Local storage driver's `stat` method, resolve `realpath` of the Storage Target's `local_path` base directory first, separately from resolving `realpath` of the target artifact path.
  - If resolving the base directory fails (for example, `ENOENT` because the mount/directory is missing, or `EACCES`/`EIO`), treat it as a storage infrastructure error (`503`) rather than a missing artifact.
  - Only when the base directory resolves cleanly and resolving or stat-ing the artifact path fails with `ENOENT` or `ENOTDIR` is the error classified as a definitive missing-artifact failure.
- **Backup File Verification Service Behavior:**
  - When `verifyArtifactOnTarget` reaches a definitive outcome (`success`, or one of the four definitive artifact failures above), insert the resulting `'success'` or `'failed'` row into `backup_file_verifications` and return it.
  - When `verifyArtifactOnTarget` encounters a transient or storage infrastructure error (after driver retries), do **not** insert a row into `backup_file_verifications`; throw an application error with HTTP status `503`.
  - In manual verification (`POST /api/backup-jobs/:id/verify`), the `503` error propagates directly to the HTTP response without writing a false `failed` verification row.
  - In scheduled verification (`scheduleVerification`), catch `503` errors from `verifyBackupFile`, log a warning with the Project ID, job ID, and error message, and break out of the verification loop without writing a false `failed` row or cascading to older Backup Jobs.
- **Result Reporting Lifecycle (`reportResult`):**
  - When `data.status === 'success'` and `verifyArtifactOnTarget` throws a `503` error:
    - Do not transition the Backup Job to `failed`.
    - Refresh the Backup Job's lease before rethrowing the `503` error: if the job is currently `triggered`, transition it to `in_progress` with `started_at = now` and `lease_expires_at = computeLeaseExpiresAt(started_at)`; if the job is already `in_progress`, update `lease_expires_at = computeLeaseExpiresAt(started_at ?? triggered_at)` and `updated_at = now`.
    - Rethrow the `503` error so the route responds with `503 Service Unavailable`.
  - When the Project integration retries `POST /api/backup-jobs/:id/result` with the same `status: 'success'` payload, the Backup Job is still `in_progress`, so `reportResult` runs `verifyArtifactOnTarget` again and transitions the job to `success` (`200 OK`) once the Storage Target responds normally.
- **Documentation Updates:**
  - Update `CLIENT.md` to document `503 Service Unavailable` on `POST /api/backup-jobs/:id/result` (and in the common error table) and instruct clients to retry `/result` with backoff when receiving `503` or network errors.
  - The `GLOSSARY.md` entry for **Backup File Verification** has already been updated to reflect completion-time, scheduled, and manual verification.

## Testing Decisions

- **Testing philosophy:** Assert only observable external behavior at the highest existing boundaries — HTTP status codes and response bodies, persisted `backup_jobs` state (`status`, `lease_expires_at`, `error_message`), and persisted `backup_file_verifications` rows — without testing private helper methods.
- **Primary seam — Express HTTP API (`buildApp()` + `supertest`) with real SQLite, real local filesystem, and `vi.spyOn(S3Client.prototype, 'send')` at the external AWS SDK boundary:**
  - Transient S3 error during `POST /api/backup-jobs/:id/result` (e.g. `503 ServiceUnavailable` on `HeadObject`, or a mid-stream error on the fallback `GetObject` SHA-256 stream) that succeeds on retry attempt 2 or 3 → returns `200 OK` with `status: 'success'` and records a single `success` row in `backup_file_verifications`.
  - Persistent transient S3 error during `POST /api/backup-jobs/:id/result` (all 3 attempts fail with `5xx` or network reset) → returns `503 Service Unavailable`, keeps the Backup Job in `in_progress` with an extended `lease_expires_at`, records zero rows in `backup_file_verifications`, and allows a subsequent `POST /api/backup-jobs/:id/result` retry to succeed with `200 OK` (`status: 'success'`).
  - S3 `NoSuchBucket` (`404`) or Local Storage Target with missing/removed `local_path` base directory during `POST /api/backup-jobs/:id/result` → returns `503 Service Unavailable`, keeps the Backup Job in `in_progress`, and records zero rows in `backup_file_verifications`.
  - Definitive missing S3 object (`NotFound` / `NoSuchKey` `404`) during `POST /api/backup-jobs/:id/result` → fails fast after 1 attempt without retrying, returns `200 OK` with `status: 'failed'`, and records a `failed` row in `backup_file_verifications`.
  - Definitive missing local artifact (`ENOENT` when `local_path` exists), size mismatch, or SHA-256 mismatch → continues returning `200 OK` with `status: 'failed'` and recording a `failed` row in `backup_file_verifications`.
  - Manual `POST /api/backup-jobs/:id/verify` on a `success` Backup Job when the Storage Target returns a persistent transient error → returns `503 Service Unavailable` and does not insert a `failed` row into `backup_file_verifications`.
- **Secondary seam — `scheduleVerification(projectId)` public service export:**
  - Because the cron scheduler calls `scheduleVerification(projectId)` directly rather than via HTTP, test at its module export that a `503` transient storage error on the latest `success` Backup Job logs a warning and returns without inserting a `failed` row in `backup_file_verifications` or cascading verification to older jobs.
- **Prior art:** Existing route, service, and driver tests (`backup-jobs-result.routes.test.ts`, `backup-verification.service.test.ts`, `s3-driver.test.ts`).

## Out of Scope

- Background asynchronous verification queues or new intermediate Backup Job statuses (such as `pending_verification`).
- Changing the maximum runtime cap (`BACKUP_JOB_MAX_RUNTIME_HOURS`) or lease duration (`BACKUP_JOB_LEASE_MINUTES`).
- Re-enabling SFTP Storage Targets (governed by ADR-0016).
- Frontend UI changes (the operator UI already surfaces HTTP error messages returned by manual verification).

## Further Notes

- Related ADRs: [ADR-0016](../../docs/adr/0016-disable-sftp-storage-targets.md), [ADR-0017](../../docs/adr/0017-job-bound-lifecycle-and-credentials.md), [ADR-0018](../../docs/adr/0018-s3-presigned-upload-grants.md).

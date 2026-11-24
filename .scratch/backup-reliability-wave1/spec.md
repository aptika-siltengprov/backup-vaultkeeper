# Backup Reliability & Docker Fixes (Wave 1)

Status: ready-for-agent

## Problem Statement

Operators and Project backup clients running MeeAtWork in production and Docker environments currently encounter three reliability and operational gaps:

1. **Fragile client retries and opaque S3 errors:** When a Project client retries a timed-out `POST /api/backup-jobs/:id/result` request while the first request is still running Backup File Verification, the concurrent retry fails with a misleading `400 Invalid status transition` error instead of succeeding idempotently. Similarly, retrying a Multipart Upload completion request fails with `409 Conflict` if already completed or `500 Internal server error` if S3 completed the upload before the manager persisted the result (`NoSuchUpload`). Raw AWS SDK client errors (such as `EntityTooSmall`, `InvalidPart`, or `NoSuchKey` on download) also leak as generic `500` responses.
2. **S3 Upload Grant split-horizon in Docker:** Presigned Upload Grants (both single-PUT and Multipart Upload parts) are signed using the Storage Target's `s3_endpoint`. In Docker deployments with an internal S3-compatible store (such as RustFS at `http://rustfs:9000`), external Project clients cannot resolve the internal hostname, while configuring an external URL forces backend S3 API calls to hair-pin through the public gateway.
3. **Scheduler tick blocking, drift, ADR-0011 noncompliance, and silent outages:** The backup scheduler awaits every scheduled Trigger and Backup File Verification sequentially with no overlap guard and no missed-minute catch-up, allowing slow verifications to cause overlapping ticks or skipped cron schedules. When a scheduled Trigger encounters an active Backup Job, the conflict is only logged instead of recording a `rejected` Backup Job as required by ADR-0011. Finally, the scheduler emits no persisted heartbeat, leaving silent scheduler crashes invisible to health checks.

## Solution

Deliver a cohesive reliability and Docker-readiness pass across the backup lifecycle, S3 Storage Target configuration, and scheduler runtime:

1. **Idempotent completion & clean S3 error mapping:** Make `/result` concurrency-safe by re-checking terminal state and idempotency inside a database transaction after verification; make Multipart Upload `/complete` idempotent on both already-completed sessions and S3 `NoSuchUpload` races via `HeadObject` fallback; and map client-caused S3 4xx errors and missing download objects to explicit `400`/`404` responses. Document retry idempotency in `CLIENT.md`.
2. **Split-horizon S3 public endpoint:** Add an optional `s3_public_endpoint` field on S3 Storage Targets (and in the Storage Target UI form) used exclusively for presigning Upload Grants while keeping `s3_endpoint` for all backend S3 control/data calls and Connection Tests.
3. **Resilient scheduler with ADR-0011 compliance & heartbeat:** Add an in-flight tick overlap guard, bounded concurrency across triggers and verifications, an in-memory missed-minute catch-up window (capped at 5 minutes), scheduled-only `rejected` Backup Job records on concurrency conflicts (`failure_reason: 'concurrency_conflict'`), and a persisted scheduler heartbeat surfaced as a non-fatal field on `GET /api/health`.

## User Stories

1. As a Project client experiencing a transient gateway timeout on `POST /api/backup-jobs/:id/result`, I want retrying the exact same completion payload while my first request is still verifying to return `200 OK` with the persisted Backup Job, so that my backup script does not falsely report failure.
2. As a Project client submitting a conflicting `/result` payload (different `file_name`, `bytes_uploaded`, `sha256`, or `status`) after an earlier concurrent request already finalized the Backup Job, I want to receive `409 Conflict` rather than `400 Invalid status transition`, so that terminal state conflicts behave consistently regardless of timing.
3. As a Project client retrying `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete` after a network drop, I want a Multipart Upload already marked `completed` in the manager to return `200 OK` with its stored `upload_id`, `file_path`, `etag`, and `bytes_uploaded`, so that retries are safe and idempotent.
4. As a Project client whose first `/complete` call succeeded on S3 but failed before the manager updated SQLite, I want my retry to recover automatically when S3 returns `NoSuchUpload` by probing `HeadObject` on the object key, persisting the completed Multipart Upload metadata, and returning `200 OK`.
5. As a Project client calling `/complete` on a Multipart Upload that no longer exists on S3 (both `NoSuchUpload` and `HeadObject` `NotFound`), I want to receive a clear `409 Conflict` error rather than an unhandled `500`, so that I know the upload must be restarted.
6. As a Project client sending invalid Multipart Upload part metadata that S3 rejects (`EntityTooSmall`, `InvalidPart`, `InvalidPartOrder`, `MalformedXML`), I want the manager to return `400 Bad Request` with a descriptive error message instead of `500 Internal server error`, so that client-side bugs are immediately distinguishable from server outages.
7. As an Owner downloading a backup archive via `GET /api/backup-jobs/:id/download` whose object was removed from S3 (`NoSuchKey` / `NotFound`), I want the API to return `404 Not Found` rather than `500 Internal server error`, so that missing artifacts surface cleanly in the UI.
8. As a Project developer integrating a backup script, I want `CLIENT.md` to clearly document retry idempotency guarantees for `/result` and `/multipart-uploads/:uploadId/complete`, so that I can implement safe retry loops without guessing edge-case status codes.
9. As an Owner deploying MeeAtWork in Docker with an internal S3-compatible store (such as RustFS), I want to configure an optional `s3_public_endpoint` on an S3 Storage Target, so that external Project clients receive reachable presigned Upload Grants while the manager continues talking to S3 over the internal Docker network.
10. As an Owner creating or editing an S3 Storage Target without a split-horizon setup, I want `s3_public_endpoint` to remain optional and fall back to `s3_endpoint` automatically, so that existing S3 configurations continue working without changes.
11. As an Owner editing an S3 Storage Target that previously had `s3_public_endpoint` set, I want to be able to clear it back to empty (`null`) and revert to signing Upload Grants with `s3_endpoint`.
12. As an Owner configuring `s3_public_endpoint`, I want invalid URLs or non-`http`/`https` protocols to be rejected with `400 Bad Request` validation errors, so that malformed endpoints are caught at save time.
13. As an Owner running a Connection Test on an S3 Storage Target with `s3_public_endpoint` configured, I want Connection Test to probe only `s3_endpoint` and not attempt to hair-pin to `s3_public_endpoint`, so that internal-only backend containers can still validate S3 connectivity.
14. As an Owner inspecting S3 Storage Targets via the API or UI, I want `s3_public_endpoint` to be visible unmasked (like `s3_endpoint`), so that I can audit which public URL clients receive.
15. As an Owner using the Storage Target form in the UI, I want clear helper text on the Public Endpoint field explaining that it is used for presigned Upload Grants and must not sit behind a path-rewriting proxy that breaks SigV4 signatures, so that I avoid misconfiguring Nginx/reverse proxies.
16. As an Owner with a Project whose Backup Schedule fires while an earlier Backup Job is still active, I want the scheduler to record a `rejected` Backup Job with `failure_reason: 'concurrency_conflict'` and an `error_message` referencing the active Backup Job ID (per ADR-0011), so that skipped scheduled runs are visible in the Backup Job history.
17. As an Owner clicking "Trigger Backup" manually while a Backup Job is already active for that Project, I want the manual Trigger endpoint to continue returning `409 Conflict` without creating a `rejected` Backup Job row, so that accidental double-clicks do not clutter job history.
18. As an Owner viewing Backup Job history in the UI, I want `failure_reason: 'concurrency_conflict'` to render with a human-readable `"Concurrency conflict"` label, so that skipped scheduled runs are immediately understandable.
19. As an Owner with many Projects on the same Backup Schedule or Verification Schedule, I want the scheduler to execute triggers and verifications with bounded concurrency rather than sequentially one-by-one, so that a few slow client endpoints or verifications do not stall all other Projects.
20. As an Owner, I want the scheduler to guard its minute tick with an in-flight overlap lock, so that a tick taking longer than 60 seconds never launches a concurrent overlapping tick.
21. As an Owner, I want the scheduler to track the last processed minute in memory and catch up on missed minutes up to a cap of 5 minutes if a tick runs long, so that short stalls do not silently drop scheduled backups.
22. As an Owner restarting a stopped scheduler container after hours of downtime, I want the scheduler *not* to replay hours of missed schedules from before the restart, so that startup does not cause a thundering herd of stale backups.
23. As an Owner monitoring the MeeAtWork stack, I want the scheduler to persist a heartbeat (`last_tick_at`, `last_tick_duration_ms`, `status`) on every completed tick and expose it on `GET /api/health` (`scheduler: { status: 'ok' | 'stale' | 'unknown', lastTickAt, lastTickDurationMs }`), so that I can detect a dead or stalled scheduler.
24. As an Owner running MeeAtWork in Docker Compose, I want `GET /api/health` to continue returning HTTP `200` even when the scheduler heartbeat is `stale` or `unknown`, so that Docker's `backend` container healthcheck does not needlessly restart the API server when the separate `scheduler` container is stopped.

## Implementation Decisions

- **Concurrent `/result` transaction boundary:** Keep `verifyArtifactOnTarget` outside the SQLite transaction (since it performs network/disk I/O), then run the terminal-status re-check, `isIdempotentResultMatch`, and `updateStatus` atomically inside a single SQLite transaction. If the job became terminal during verification, return the persisted job on idempotent match or throw `409 Conflict` on mismatch.
- **Multipart `/complete` idempotency & recovery:**
  - Check `upload.status === 'completed'` before enforcing active-lease or open-state guards, returning the persisted `{ upload_id, file_path, etag, bytes_uploaded }` with `200 OK`.
  - When `upload.status === 'open'` and S3 `CompleteMultipartUpload` throws `NoSuchUpload`, issue `HeadObject` for `upload.object_key`: if found, persist `completed` with the object's normalized ETag and `ContentLength` and return `200 OK`; if `NotFound`/`NoSuchKey`, throw `409 Conflict`.
- **S3 error mapping:** Introduce a focused S3 error translation helper in the backup module so AWS SDK 4xx client errors during multipart completion (`EntityTooSmall`, `InvalidPart`, `InvalidPartOrder`, `MalformedXML`) throw `400 AppError` and `NoSuchKey`/`NotFound` during backup download throws `404 AppError`.
- **Split-horizon `s3_public_endpoint`:**
  - Append-only SQLite migration adding nullable `s3_public_endpoint TEXT` to `storage_targets`.
  - Update Storage Target validation schemas (create and update) to accept optional/nullable `s3_public_endpoint` validated as `http:` or `https:` URL when non-empty, normalizing empty strings to `null` on update.
  - Expose `s3_public_endpoint` unmasked in Storage Target list/detail responses.
  - Update the S3 presigner client construction for both single-PUT Upload Grants and Multipart Upload part signing to use `target.s3_public_endpoint || target.s3_endpoint`, while keeping all backend S3 commands (`HeadBucket`, `HeadObject`, `GetObject`, `Create/Complete/AbortMultipartUpload`) on `target.s3_endpoint`.
  - Update the frontend Storage Target form schema and S3 fields component to include the optional `s3_public_endpoint` input with SigV4 proxy guidance.
- **ADR-0011 scheduled concurrency conflict:**
  - Add `'concurrency_conflict'` to `BACKUP_FAILURE_REASONS` in backend job schemas and to the frontend `BackupFailureReason` union and label map (`"Concurrency conflict"`).
  - In the backup trigger service, when an active job exists and `opts.mode === 'scheduled'`, insert a `rejected` Backup Job record with `triggered_by: 'scheduled'`, `failure_reason: 'concurrency_conflict'`, `completed_at: now`, and an `error_message` referencing the active job ID, and return it instead of throwing `409`. Preserve the `409 Conflict` throw for `opts.mode === 'manual'`.
  - Add a brief clarification note to ADR-0011 noting that `rejected` conflict records apply to scheduled triggers (while manual triggers return `409`) and documenting the in-flight overlap guard and bounded in-memory catch-up.
- **Scheduler reliability & heartbeat:**
  - Add an in-flight tick lock in the scheduler loop so overlapping ticks are skipped with a warning log.
  - Maintain an in-memory `lastProcessedMinute` cursor (initialized on first tick, never persisted across restarts) and evaluate missed minutes sequentially up to a cap of 5 minutes per tick.
  - Execute matching triggers and matching verifications with bounded concurrency (limit 5) using `Promise.allSettled` so one slow project cannot block unrelated projects.
  - Append-only SQLite migration adding a generic `process_heartbeats` table (`process_name TEXT PRIMARY KEY`, `last_tick_at TEXT NOT NULL`, `last_tick_duration_ms INTEGER NOT NULL`, `status TEXT NOT NULL`, `updated_at TEXT NOT NULL`).
  - Upsert the `'scheduler'` heartbeat row at the end of every tick (recording duration and `'ok'` or `'error'`).
  - Extend `GET /api/health` to query `process_heartbeats` for `'scheduler'` and include `scheduler: { status: 'ok' | 'stale' | 'unknown', lastTickAt: string | null, lastTickDurationMs: number | null }` (marking `stale` when `last_tick_at` is older than 3 minutes, `unknown` when no row exists) while always returning HTTP `200`.
- **Client documentation:** Update `CLIENT.md` with retry idempotency notes for `/result` and `/multipart-uploads/:uploadId/complete`.

## Testing Decisions

- **Testing philosophy:** Test only external, observable behavior at the highest practical seam (HTTP status codes, JSON payloads, persisted SQLite rows, presigned URL hosts, and rendered UI elements). Avoid asserting on internal helper calls or private implementation details.
- **Seam 1 — Backend HTTP API (`buildApp()` + `supertest` against real SQLite):**
  - Mock only AWS SDK S3 / presigner calls and outbound trigger `fetch`.
  - Cover concurrent `/result` retries (idempotent `200` vs. conflicting `409`), multipart `/complete` idempotency (`200` on already-completed, `NoSuchUpload` → `HeadObject` recovery vs. `409`, S3 4xx → `400`), download `NoSuchKey` → `404`, `Storage Target` CRUD + `s3_public_endpoint` presigning vs. `s3_endpoint` control calls & `Connection Test`, and `GET /api/health` scheduler heartbeat states (`ok`, `stale`, `unknown`) with HTTP `200`.
  - Prior art: existing backup job result/resilience, multipart, upload-url, download, and health route test suites.
- **Seam 2 — Scheduler tick (`executeTick(now)` against real SQLite):**
  - Mock only outbound trigger `fetch` and storage verification drivers.
  - Cover the in-flight overlap guard, bounded concurrency across multiple projects, in-memory `lastProcessedMinute` catch-up capped at 5 minutes, scheduled concurrency conflict recording a `rejected` Backup Job (`failure_reason: 'concurrency_conflict'`) while manual trigger throws `409`, and `process_heartbeats` persistence.
  - Prior art: existing scheduler and scheduler-projects Vitest suites.
- **Seam 3 — Frontend components (React Testing Library + jsdom):**
  - Cover S3 Storage Target create/edit modal accepting, validating, and clearing `s3_public_endpoint`, and rendering the `"Concurrency conflict"` label for `failure_reason: 'concurrency_conflict'`.
  - Prior art: existing frontend modal and backup job component tests.

## Out of Scope

- Backup retention policies and artifact pruning (Wave 2 — Finding #1).
- Orphaned local/S3 file cleanup on job failure/cancel/expiry and Project Archive/Permanent Delete (Wave 2 — Finding #2).
- Single-PUT S3 verification size threshold / `GetObject` cap (Wave 3 — Finding #3).
- SSRF guard IPv4-mapped IPv6 fix, `SSRF_ALLOWLIST`, and `local_path` base directory restriction (Wave 3 — Finding #7).
- `BETTER_AUTH_SECRET` decryption error hardening and key-rotation CLI (Wave 3 — Finding #8).
- Outbound failure/overdue alerting channels (webhook/email/Slack) and Backup Dashboard UI banners for stale scheduler heartbeats.
- Any changes to `GLOSSARY.md` (no new domain entities introduced).

## Further Notes

- For Docker Compose deployments using the bundled RustFS service behind Nginx, `s3_public_endpoint` should point to a non-rewritten public origin (for example `http://mee-at-work.null` matching the `/backups` proxy block) rather than a path-rewritten prefix like `/rustfs/`, because path rewrites alter the canonical URI and invalidate AWS SigV4 signatures.

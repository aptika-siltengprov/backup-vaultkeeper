# Backup Hardening

Status: ready-for-agent

## Problem Statement

An operator using MeeAtWork to orchestrate and monitor backups across self-hosted **Project**s cannot currently trust the system's isolation, lifecycle visibility, or green status indicators:

1. **Unscoped credential exposure and cross-Project file access:** Any valid **Backup Key** from any active **Project** can omit a job reference and dump master credentials for every **Storage Target**. Furthermore, clients submit arbitrary file paths when completing a **Backup Job**, allowing one **Project** to claim, trigger **Backup File Verification** on, or download another **Project**'s backup archive on a shared **Storage Target**, or escape a `local` **Storage Target** directory through symlinks.
2. **Credential exfiltration via trigger payload:** Outbound **Trigger** payloads supply a `callback_url` that clients authenticate against using their **Backup Key**, turning a leaked **Trigger Token** into a **Backup Key** exfiltration vector.
3. **Invisible failures and permanent lockouts:** Self-reported backups only record a **Backup Job** after upload finishes, leaving crashed in-flight runs invisible. Meanwhile, once any **Backup Job** enters `in_progress`, it never expires—so a client crash mid-upload permanently locks the **Project** with `409 Conflict` until manual intervention.
4. **False green health signals:** Client completion claims immediately mark a **Backup Job** `success` without verifying that the file exists or matches its reported size on the **Storage Target**. Scheduled **Backup File Verification** checks zero jobs for unified **Project**s because it queries the legacy `app_id` column instead of `project_id`. Local-time vs. UTC cron evaluation mismatches between the scheduler and summaries skew timing, `local` **Storage Target**s fail in containerized deployments with no upload endpoint or shared volume, and silently dead schedules or self-reported jobs never raise an **Overdue Backup** indicator.
5. **Unverified SFTP attack surface:** **Storage Target**s of type `sftp` skip host-key verification on downloads and verification, bypass storage SSRF checks, and lack checksum/path hardening.

## Solution

Harden the Backup Monitoring domain end-to-end as one cohesive security, reliability, and visibility upgrade:

- **Single job-bound lifecycle:** Every **Backup Job**—manual, scheduled, or self-reported—must start in an active state (`triggered` or `in_progress`), respect a bounded lease with optional heartbeat renewal and automatic sweeper expiry, acquire **Storage Target** access exclusively via that active job, write to a canonical per-**Project**, per-job namespace, and pass server-side **Backup File Verification** before achieving `success`.
- **No `callback_url` forwarding and no unhardened SFTP:** Remove `callback_url` from outbound **Trigger** payloads so clients always report to their configured MeeAtWork base URL, support streaming manager uploads and a shared Compose volume for `local` **Storage Target**s, and reversibly disable `sftp` **Storage Target**s pending dedicated hardening.
- **Accurate unified telemetry:** Finish the ADR-0014 `project_id` cutover, standardize all cron evaluation on UTC, and surface a derived **Overdue Backup** indicator whenever a **Project** exceeds its schedule or **Expected Backup Interval** plus grace period.

## User Stories

### Job-Bound Lifecycle & Concurrency
1. As a backup client running on an internal schedule, I want to start a self-reported **Backup Job** explicitly before accessing storage or uploading data, so that in-flight runs are visible to the operator and follow the same concurrency rules as triggered jobs.
2. As an operator, I want every active **Backup Job** for a **Project** to be enforced atomically at both the application and database layers, so that two concurrent runs can never collide on the same **Project**.
3. As a backup client responding to an inbound **Trigger**, I want my job to move from `triggered` to `in_progress` automatically upon fetching **Storage Target** credentials or beginning a `local` upload, so that the operator sees active transfer progress immediately.
4. As an operator, I want legacy one-shot post-hoc self-reporting to be retired with a clear deprecation error (`410 Gone`), so that no backup can bypass job initialization, concurrency locks, or path isolation.
5. As an operator, I want any `triggered` or `in_progress` **Backup Job** whose client stops heartbeating or crashes to expire automatically to `failed`, so that a **Project** is never permanently locked out of future backups.
6. As a client executing a long-running backup, I want to renew my active job's lease periodically within a global maximum runtime cap, so that legitimate large transfers do not time out prematurely while runaway jobs are still bounded.
7. As an operator, I want late completion callbacks arriving after a **Backup Job** has already expired to `failed` to be rejected (`409 Conflict`), so that job state transitions remain strictly monotonic and never resurrect terminal failures.

### Credential Scoping & Path Isolation
8. As an operator, I want **Storage Target** credential requests to require an active, Project-owned **Backup Job** tied to that exact **Storage Target**, so that a compromised **Backup Key** for one **Project** cannot enumerate or dump secrets for other **Storage Target**s.
9. As an operator, I want a **Backup Key** belonging to an archived **Project**, or a job targeting an `inactive` or disabled **Storage Target**, to be rejected before returning any credentials or starting a job, so that paused or soft-deleted resources cannot be used.
10. As an operator, I want every client's backup archive to be confined server-side to `<project_id>/<job_id>/<file_name>`, with the client supplying only a basename, so that one **Project** cannot read, overwrite, verify, or download another **Project**'s backup files on a shared **Storage Target**.
11. As an operator using a `local` **Storage Target**, I want symlink targets outside the configured base directory to be resolved and rejected on read, write, and verification, so that a crafted or misplaced symlink cannot leak arbitrary host files.
12. As an operator downloading a backup archive from the UI or API, I want the `Content-Disposition` filename sanitized, so that malicious filenames cannot inject response headers.

### Trigger Security & Client Contract
13. As an operator, I want outbound **Trigger** requests to carry only the `job_id` and `storage_target_id` without a `callback_url`, so that a leaked **Trigger Token** cannot redirect a client's **Backup Key** to an attacker-controlled server.
14. As a client developer integrating with MeeAtWork, I want updated integration documentation describing `/start`, job-bound `/credentials`, `<project_id>/<job_id>/` object naming, `local` uploads, `/heartbeat`, required completion fields, and UTC cron behavior, so that clients implement the hardened contract accurately.

### Local Storage Uploads & Verification
15. As a backup client targeting a `local` **Storage Target** from another container or host, I want to stream my archive to an authenticated manager upload endpoint while MeeAtWork computes byte count and SHA-256 on the fly, so that `local` targets work without shared client-host volume mounts or exposing host filesystem paths.
16. As an operator deploying with Docker Compose, I want the API server and scheduler containers to share a dedicated backup volume, so that **Backup File Verification** and downloads executed by separate processes operate on the exact same `local` files.
17. As an operator, I want **Backup Job** completion to require a positive uploaded byte count (and optional SHA-256 checksum) and automatically execute server-side **Backup File Verification** before confirming `success`, so that missing, zero-byte, size-mismatched, or corrupted uploads are immediately flagged as `failed`.
18. As an operator using an `s3` **Storage Target**, I want completion and scheduled **Backup File Verification** to check object existence and exact byte size via object metadata rather than streaming multi-gigabyte archives on every tick, so that verification remains fast and low-bandwidth.
19. As an operator, I want scheduled **Backup File Verification** to find and check successful **Backup Job**s for unified **Project**s reliably, so that automated integrity checks actually execute instead of silently evaluating zero jobs.

### UTC Schedules, Overdue Detection & SFTP Pause
20. As an operator, I want all **Backup Schedule** and **Verification Schedule** cron expressions to be evaluated in UTC by both the scheduler and summary calculations, and labeled `(UTC)` in the UI, so that displayed next-run times match actual execution regardless of host timezone.
21. As an operator using self-reported backups without a **Backup Schedule**, I want to configure an optional **Expected Backup Interval** per **Project**, so that MeeAtWork knows how frequently a backup ought to complete.
22. As an operator, I want to see an **Overdue Backup** indicator on the **Project Card**, **Project Hub** Backups tab, and Backup Dashboard whenever an active **Project** has no successful backup within its schedule or **Expected Backup Interval** plus grace period, so that silent backup failures are surfaced promptly.
23. As an operator, I want `sftp` **Storage Target**s disabled everywhere until SFTP security hardening is completed, while preserving historical SFTP targets, jobs, and **Backup File Verification** records read-only (with soft-delete still permitted), so that existing audit history stays intact without exposing unverified host-key or SSRF risks.

## Implementation Decisions

### Domain Model & ADRs
- Extend the domain glossary with **Expected Backup Interval** and **Overdue Backup**.
- Record ADR-0016 (*SFTP Storage Targets disabled pending hardening*, referencing ADR-0010 and listing host-key verification, SSRF checks on `sftp_host`, path isolation, and checksum verification as re-enable prerequisites).
- Record ADR-0017 (*Job-bound lifecycle and credentials*, partially superseding ADR-0008 and the callback-URL decision of ADR-0009; `callback_url` column remains intact in the schema as unpopulated legacy storage without destructive table rebuilds).

### Schema & Migration Changes (Append-Only)
- Backfill `backup_jobs.project_id` from legacy `app_id` where a matching **Project** exists; update all backup job, scheduled verification, summary, and dashboard queries in the backup and project-hub modules to join and filter solely on `project_id` and exclude archived **Project**s (`archived_at IS NULL`).
- Add `lease_expires_at` and `sha256` nullable columns on `backup_jobs`.
- Add a partial unique index on `backup_jobs(project_id)` scoped to `status IN ('triggered', 'in_progress')` to enforce the one-active-job-per-**Project** invariant transactionally at the database layer.
- Add nullable `expected_backup_interval_hours` column on `projects`.

### Job Lifecycle, Leases & Scheduler Sweep
- Typed configuration adds `BACKUP_JOB_LEASE_MINUTES` (default `30`) and `BACKUP_JOB_MAX_RUNTIME_HOURS` (default `24`), documented alongside existing environment configuration. The `triggered` timeout remains `30s`.
- **New endpoint `POST /api/backup-jobs/start`** (authenticated by **Backup Key**): accepts `{ storage_target_id? }` defaulting to the **Project**'s **Default Storage Target**; rejects archived **Project**s, missing/inactive **Storage Target**s, disabled `sftp` targets, and concurrent active jobs (`409`); inserts an `in_progress` job (`triggered_by = 'self'`, `started_at = now`, `lease_expires_at = now + lease`) inside a transaction and returns `{ job_id, storage_target_id, path_prefix }` where `path_prefix` is `<project_id>/<job_id>/`.
- **New endpoint `POST /api/backup-jobs/:id/heartbeat`** (authenticated by **Backup Key**): verifies Project ownership and `in_progress` state, and extends `lease_expires_at` up to the hard cap of `started_at + BACKUP_JOB_MAX_RUNTIME_HOURS`.
- **Retired endpoint `POST /api/backup-jobs/report`**: returns `410 Gone` instructing callers to use `POST /api/backup-jobs/start` followed by completion on `POST /api/backup-jobs/:id/result`.
- **Sweeper**: both the 60-second scheduler tick and lazy active-job checks transition expired `triggered` (`triggered_at + 30s < now`) and expired `in_progress` (`lease_expires_at < now` or `started_at + max_runtime < now`) jobs to `failed` with an explicit timeout error message. Calling `/result` on an already expired/`failed` job returns `409 Conflict` and preserves `failed` as terminal.

### Credentials, Trigger Payload, Path Isolation & Verification
- **Trigger payload**: outbound trigger requests send `{ job_id, storage_target_id }` only (`callback_url` omitted); clients construct all endpoints from their configured `BACKUP_MONITOR_URL`.
- **Credential fetch (`GET /api/storage-targets/:id/credentials`)**: `job_id` query parameter is mandatory. Validated conditions: job exists, belongs to the authenticated **Backup Key**'s **Project**, has status `triggered` or `in_progress`, `job.storage_target_id === :id`, target has `status = 'active'` and an enabled type (`s3`), and the **Project** is not archived. First access transitions a `triggered` job to `in_progress` and initializes `lease_expires_at`. Responses for `local` targets omit raw host filesystem paths (clients use the upload endpoint instead).
- **Completion (`POST /api/backup-jobs/:id/result`)**:
  - Failed reports transition directly to `failed` without file verification.
  - Success reports accept a `file_name` basename only (rejecting path separators or traversal segments), construct canonical `file_path = <project_id>/<job_id>/<file_name>`, require `bytes_uploaded > 0`, accept optional 64-hex `sha256`, and invoke **Backup File Verification** before finalizing status: if the file is missing, byte size differs from `bytes_uploaded`, or `sha256` mismatches (where verified), the job completes as `failed` with a clear verification failure message alongside the persisted **Backup File Verification** record.
  - **S3 verification** checks existence and `ContentLength === bytes_uploaded` via `HeadObject` without full object streaming.
  - **Local driver** enforces canonical containment using `fs.promises.realpath()` on both the target's root directory and the resolved archive path prior to `stat`, `openStream`, or write, rejecting symlink escapes; `local` verification checks size and, when `sha256` is recorded, computes and compares the file SHA-256 digest.
  - **Download endpoint** sanitizes the `Content-Disposition` filename.
- **Local streaming upload (`PUT /api/backup-jobs/:id/upload`)**: authenticated by **Backup Key**, requires an active Project-owned job bound to an active `local` **Storage Target**, accepts a basename `file_name` (query or header), transitions `triggered` → `in_progress` if needed, streams directly to `<project_id>/<job_id>/<file_name>` under `realpath` containment while hashing `sha256` and counting bytes, cleans up partial files on stream abort/error, and records verified upload metadata so subsequent `/result` can confirm completion cleanly.
- **Container orchestration**: both full and lean production Compose configurations mount a shared backup volume between the API server and scheduler containers at the same path.

### UTC Cron, Overdue Backup & SFTP Disable
- **UTC cron**: scheduler minute-tick matching uses UTC date accessors everywhere, matching summary next-run calculation; frontend Backup Schedule and Verification Schedule fields display `(UTC)`.
- **Overdue Backup**: pure domain computation evaluates an active **Project**'s expected interval from its **Backup Schedule** (UTC cron interval) when configured, falling back to `expected_backup_interval_hours`, or returns not applicable when neither is set or the **Project** is archived. A **Project** enters **Overdue Backup** when no `success` job completed within `interval + max(15 minutes, 25% of interval)`. Computed dynamically in summary endpoints (`overdue`, `overdue_since`) and rendered on **Project Card**s, the **Project Hub** Backups tab, and the Backup Dashboard.
- **SFTP disable**: shared constant `ENABLED_STORAGE_TARGET_TYPES = ['s3', 'local']` enforced across backend Zod/domain validation and surfaced to the frontend via the Storage Targets API. Create/update, **Connection Test**, `/start`, `/credentials`, outbound triggers, **Backup File Verification**, and downloads reject `sftp` targets with `4xx`; scheduled or manual verifications on legacy SFTP jobs record a non-connecting `"SFTP disabled"` error result rather than connecting. UI disables `sftp` in the type picker and Default Storage Target selector, tags existing SFTP targets with a `Disabled` badge, restricts actions on them to Soft-delete, preserves historical jobs/verifications, and leaves any existing Default Storage Target reference untouched. Full Compose places its `sftp` service under an opt-in `sftp` profile.

## Testing Decisions

Good tests verify externally observable behavior across system boundaries—HTTP status codes, response payloads, database state visible through subsequent API/tick calls, and rendered UI states—rather than asserting internal store functions, SQL queries, or implementation details. Tests should live at the highest practical seam with minimal mocking (mocking only external boundaries such as S3 SDK clients, outbound `fetch` triggers, or wall-clock time).

### Primary Testing Seams
1. **HTTP API seam (`buildApp()` + `supertest` against SQLite):** Highest seam covering routes, Zod schemas, auth guards (**Backup Key** and user session), transactions, partial unique indexes, state transitions, and responses.
   - *Prior art:* existing backup key, project trigger/archive, project-hub, and storage-target route integration suites.
   - *Covers:* `/start`, `/heartbeat`, `/result`, `410` on `/report`, job-bound `/credentials`, `<project_id>/<job_id>/` path enforcement, `409` on expired or concurrent jobs, `local` `/upload` streaming + abort cleanup, `sftp` `4xx` rejections, `expected_backup_interval_hours` CRUD, `overdue` summaries, archived **Project** exclusion, sanitized download headers, and omitted `callback_url` in mocked trigger fetches.
2. **Scheduler tick seam (`executeTick(now)` + `cronMatches(expr, date)`):** Directly tests minute-level cron matching under non-UTC process timezones, expiry sweeps of `triggered` and `in_progress` jobs, and scheduled verification on unified `project_id` rows.
   - *Prior art:* existing scheduler cron and scheduler project suites.
3. **Database migration seam (`initDatabase()`):** Tests idempotency and legacy `app_id` → `project_id` backfill plus new columns and unique active-job index against a realistic pre-migration SQLite fixture.
   - *Prior art:* existing database schema initialization suite.
4. **Storage driver & pure domain seams:**
   - **Storage drivers** (`local` and `s3` driver tests): test `realpath` symlink escape rejection against real temporary directories and `HeadObject`/size verification against mocked S3 SDK responses.
   - **Overdue Backup pure domain helper**: test cron-derived intervals, hour-based intervals, exact `max(15 min, 25%)` grace boundaries, and archived/unconfigured cases.
   - *Prior art:* existing local/s3 driver test suites and pure domain filter/assertion suites.
5. **Frontend React Testing Library seam:** Test **Project Hub** Backups tab, **Project Card**s, **Backup Config** dialog (`(UTC)` labels and Expected Backup Interval input), and Storage Targets page (`Disabled` badge, disabled `sftp` picker, soft-delete allowed) via user interactions and mocked API boundaries.
   - *Prior art:* existing `ProjectBackupsTab`, `BackupConfigDialog`, and Storage Targets route tests.

## Out of Scope

- Audit findings scored Medium (5.0–7.4) or Low (1.0–4.9) except where directly required as prerequisites (specifically the UTC cron fix for **Overdue Backup**, `app_id` → `project_id` dashboard cleanup, partial active-job index, and `Content-Disposition` sanitization).
- `/v1` API URL prefixing or multi-version compatibility shims.
- Per-**Project** overrides for lease duration or maximum runtime.
- Backup retention pruning policies or **Permanent Delete** cleanup of remote objects on **Storage Target**s.
- Hardening and re-enabling `sftp` **Storage Target**s (tracked via ADR-0016 revisit criteria).

## Further Notes

- Delivered in 10 ordered vertical slices tracked as tickets in this directory, starting with the unblocked prerequisites (`01`–`03`) before breaking client-contract changes (`04`–`08`) and concluding with `09` **Overdue Backup** and `10` SFTP disable + ADRs.
- Client integration documentation and repository documentation contradictions (including **Backup Key** hashing accuracy) are updated once all client-facing contract changes (`04`–`07`) are in place (`08`).

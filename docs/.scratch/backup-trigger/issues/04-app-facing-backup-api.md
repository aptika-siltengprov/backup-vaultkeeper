Status: ready-for-agent

## What to build

Three App-facing API endpoints that allow monitored Apps to interact with the monitoring system via their App Key. All three endpoints use `requireAppKey` middleware (ADR-0004). These form the App's side of the two-step credential flow and the self-reporting path.

### Endpoint 1: Self-reported backup — `POST /api/backup-jobs/report`

An App reports a completed backup it performed on its own (e.g., via cron). The payload includes:
- `storage_target_id` (required) — must reference an existing, non-soft-deleted Storage Target
- `status` (required) — `'success'` or `'failed'`
- `bytes_uploaded` (optional, integer)
- `duration_seconds` (optional, integer)
- `error_message` (optional, text — required when status is `'failed'`)

The endpoint creates a `backup_jobs` record with `triggered_by: 'self'` and the provided status directly (no `triggered` or `in_progress` intermediate states). The `triggered_at` is set to now. The concurrency guard does NOT apply to self-reported backups.

Reject with 400 if the Storage Target is unknown, soft-deleted, or if status is `'failed'` without an error message.

### Endpoint 2: Credential fetch — `GET /api/storage-targets/:id/credentials`

An App fetches the unmasked Storage Target credentials after receiving a trigger command. Query parameter: `job_id` (the backup job that triggered this fetch).

The endpoint:
1. Looks up the Storage Target by ID (reject 404 if not found or soft-deleted)
2. Reads the actual (decrypted) credentials from the DB — this means reading the raw secret columns (s3_access_key, s3_secret_key, sftp_password, sftp_private_key) WITHOUT applying Secret Masking
3. Returns the full Storage Target config with unmasked secrets, grouped by type:
   - S3: endpoint, region, bucket, access_key, secret_key, path
   - Local: path
   - SFTP: host, port, username, private_key, password, path
4. Transitions the referenced backup job from `triggered` → `in_progress` (sets `started_at` to now). If the job is not in `triggered` status, return the credentials anyway but do not change the status.

The response includes the target type so the App knows which credential fields to use.

### Endpoint 3: Result callback — `POST /api/backup-jobs/:id/result`

An App reports the outcome of a triggered backup. The payload includes:
- `status` (required) — `'success'` or `'failed'`
- `bytes_uploaded` (optional, integer)
- `duration_seconds` (optional, integer)
- `error_message` (optional, text — required when status is `'failed'`)

The endpoint validates the status transition using the core service's `updateStatus` function (only `in_progress` → `success`/`failed` is valid). Updates `completed_at` to now. Returns 400 for invalid transitions (e.g., trying to report a result for a job that's still `triggered` and hasn't fetched credentials).

### Backend schemas (ADR-0006)

Zod validation schemas (snake_case) for:
- Self-report request body
- Result callback request body
- Credential response shape (per target type)

### Route-level tests (Supertest + buildApp)

Following the pattern in `storage-targets-routes.test.ts`:
- Auth guards: all three endpoints return 401 without App Key, 403 with wrong App Key
- Self-report: creates record with `triggered_by: 'self'`, rejects unknown Storage Target, rejects failed without error_message
- Credential fetch: returns unmasked S3/SFTP/local credentials, returns 404 for deleted target, transitions job to `in_progress`
- Result callback: updates status correctly, rejects invalid transitions, records metadata fields

## Acceptance criteria

- [ ] `POST /api/backup-jobs/report` creates a self-reported backup_jobs record with correct fields
- [ ] Self-report rejects unknown or soft-deleted Storage Target IDs with 400
- [ ] Self-report rejects `failed` status without an error_message
- [ ] `GET /api/storage-targets/:id/credentials` returns unmasked secrets for the target type
- [ ] Credential fetch transitions the backup job from `triggered` to `in_progress`
- [ ] Credential fetch returns 404 for soft-deleted or nonexistent targets
- [ ] `POST /api/backup-jobs/:id/result` updates status and records metadata fields
- [ ] Result callback rejects invalid status transitions with 400
- [ ] All three endpoints require App Key authentication
- [ ] Backend Zod schemas exist for all request/response shapes (snake_case per ADR-0006)
- [ ] Route-level tests cover all above behaviors

## Blocked by

- `01-backup-jobs-table-and-core-service`
- `03-default-storage-target`

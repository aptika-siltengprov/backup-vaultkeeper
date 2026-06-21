# Backup Trigger Workflow

Status: ready-for-agent

## Problem Statement

Operators manage multiple self-hosted Apps that produce backup data, and configured Storage Targets as destinations for that data. However, there is no way to manually initiate a backup on a monitored App from the dashboard. Operators must SSH into each App or rely on cron schedules, with no visibility into whether the backup actually succeeded, how long it took, or how much data was uploaded. The monitoring system records nothing — it is currently a registry of Apps and Storage Targets with no backup event history.

## Solution

Operators trigger a backup on a specific App from the App detail page. The monitoring system sends a webhook command to the App, the App fetches Storage Target credentials from the monitoring system, performs the backup, uploads the data to the Storage Target, and reports the result back. Every backup — whether manually triggered or self-reported by the App — is recorded in a unified backup history visible on the App detail page.

## User Stories

1. As an operator, I want to trigger a backup on a specific App from its detail page, so that I can initiate backups on demand without SSH access to the App.
2. As an operator, I want to see the App's default Storage Target when triggering a backup, so that I know where the data will be uploaded.
3. As an operator, I want to override the default Storage Target at trigger time, so that I can redirect the backup when the default is unavailable or I prefer a different destination.
4. As an operator, I want to see the status badge of the default Storage Target, so that I can visually assess whether it is likely reachable before triggering.
5. As an operator, I want to see a "Retry" action on failed backup jobs, so that I can quickly re-trigger a backup without navigating away from the history.
6. As an operator, I want to see the full history of backups for an App, so that I can audit what happened over time.
7. As an operator, I want to see the status of each backup job (triggered, in_progress, success, failed, rejected), so that I know the current state at a glance.
8. As an operator, I want to see whether a backup was manually triggered or self-reported by the App, so that I understand how it was initiated.
9. As an operator, I want to see the duration and size of completed backups, so that I can spot anomalies (e.g., a backup that is unusually small or fast).
10. As an operator, I want to see the error message for failed or rejected backups, so that I can diagnose what went wrong.
11. As an operator, I want to be prevented from triggering a new backup while one is already active for the same App, so that I avoid concurrent uploads to the same Storage Target.
12. As an operator, I want to be notified via toast when a backup result arrives asynchronously, so that I know the outcome without refreshing the page.
13. As an operator, I want to see backup history for soft-deleted Apps when viewing them explicitly, so that historical records are not lost.
14. As an operator, I want the monitoring system to be the single source of truth for Storage Target credentials, so that I never need to configure credentials on the App side.
15. As an operator, I want the App to authenticate the incoming trigger request, so that only the monitoring system can command the App to run a backup.
16. As an operator, I want to regenerate a lost Trigger Token from the App settings, so that I can recover if the token was not saved at creation time.
17. As an operator, I want self-reported backups from Apps to appear in the same history as triggered backups, so that I have one unified view of all backup activity.
18. As an operator, I want self-reported backups to be rejected if they reference an unregistered Storage Target, so that the history only contains backups to known destinations.

## Implementation Decisions

### 1. Webhook push from monitoring system to App

The monitoring system makes an outbound HTTP POST to the App's fixed endpoint at `<app-url>/api/backup/trigger`. This is a synchronous request — the monitoring system waits for the App to respond with 200 (accepted) or an error. The endpoint path is a fixed convention, not configurable per App.

### 2. Two-step credential flow

The trigger webhook payload is intentionally minimal — it contains only a `job_id` and a `callback_url`. No Storage Target credentials are sent in the push channel. The App then makes a separate authenticated request back to the monitoring system to fetch the unmasked Storage Target credentials:

- **Trigger payload** (monitoring system → App):
  ```
  POST <app-url>/api/backup/trigger
  Authorization: Bearer <trigger_token>
  { "job_id": "<id>", "callback_url": "<url>" }
  ```

- **Credential fetch** (App → monitoring system):
  ```
  GET /api/storage-targets/:id/credentials?job_id=<id>
  Authorization: Bearer <app_key>
  ```

This keeps secrets out of the push channel and reuses the existing App Key authentication mechanism (ADR-0004).

### 3. Trigger Token authentication (inbound to App)

Each App has a single Trigger Token, generated at App creation time. The token follows the same "generate once, show once" pattern as App Keys, but with a critical difference: the monitoring system must **send** the plain token, so it cannot store only a hash. The plain token is **encrypted at rest** in the database using `BETTER_AUTH_SECRET` as the encryption key. The system decrypts it when sending the trigger webhook. The App verifies it by hashing the incoming value and comparing against its own stored hash.

The operator can regenerate a lost Trigger Token from the App settings — the old token is replaced, the new one is shown once.

### 4. Dual-secret App configuration

Each App requires two secrets to participate in the trigger workflow:

- **Trigger Token** — to verify incoming trigger commands from the monitoring system
- **App Key** — to authenticate credential fetch and result callback requests back to the monitoring system

### 5. Single default Storage Target per App

Each App has exactly one default Storage Target assigned (a new nullable FK `default_storage_target_id` on the `apps` table). This is configured in the App edit form. At trigger time, the default is pre-selected but the operator can override it via a dropdown in the trigger modal. The system does not automatically check availability — the operator decides, with the Storage Target's status badge serving as a visual hint.

### 6. Concurrency guard

Only one backup job per App can be in `triggered` or `in_progress` status at a time. If an active job exists, the trigger endpoint returns an error and no new `backup_jobs` record is created. Self-reported backups bypass this guard since they arrive as completed events, not new triggers.

### 7. Backup job lifecycle and statuses

The `backup_jobs` table tracks every backup event with the following status transitions:

- **Triggered backups**: `triggered` → `in_progress` (when App fetches credentials) → `success` or `failed` (when App reports result)
- **Rejected backups**: `rejected` (when App returns non-200 to the trigger webhook, set immediately)
- **Self-reported backups**: arrive directly as `success` or `failed` (no `triggered` or `in_progress` states)

A `triggered_by` field distinguishes `manual` (operator-triggered) from `self` (App self-reported).

### 8. Backup jobs table schema

New table `backup_jobs` with the following columns:

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | Unique identifier (prefixed `bk_`) |
| `app_id` | INTEGER FK → apps | Not null |
| `storage_target_id` | INTEGER FK → storage_targets | Not null |
| `triggered_by` | TEXT | `'manual'` or `'self'` |
| `status` | TEXT | `'triggered'`, `'in_progress'`, `'success'`, `'failed'`, `'rejected'` |
| `triggered_at` | TEXT (ISO 8601) | When the trigger was sent (manual) or reported (self) |
| `started_at` | TEXT (ISO 8601), nullable | When the App began uploading (set at credential fetch) |
| `completed_at` | TEXT (ISO 8601), nullable | When the App finished uploading |
| `bytes_uploaded` | INTEGER, nullable | Reported by App |
| `duration_seconds` | INTEGER, nullable | Reported by App |
| `error_message` | TEXT, nullable | For `failed` and `rejected` statuses |
| `callback_url` | TEXT, nullable | Set for triggered backups, null for self-reported |
| `created_at` | TEXT (ISO 8601) | Record creation |
| `updated_at` | TEXT (ISO 8601) | Last update |

Foreign keys reference `apps` and `storage_targets`. Backup job records are **not** cascade-deleted when an App is soft-deleted — they are preserved as historical records.

### 9. Self-reported backup endpoint

Apps can report completed backups via a new App Key-authenticated endpoint. The payload includes the Storage Target ID, status (`success` or `failed`), and optional metadata (bytes, duration, error message). The endpoint validates that the referenced Storage Target exists and is not soft-deleted. If the Storage Target is unknown, the report is rejected with a 400.

### 10. Async result callback

When an App completes a triggered backup, it POSTs the result to the `callback_url` provided in the trigger payload. The callback endpoint is App Key-authenticated and updates the `backup_jobs` record with the final status, duration, size, and optional error message. The frontend receives a toast notification when the result arrives (via polling or page refetch on the App detail page).

### 11. Trigger Token management

The Trigger Token is generated when an App is created. It is encrypted at rest and decrypted only when the monitoring system needs to send it in a trigger webhook. The token is shown to the operator exactly once at creation time. A regenerate action is available in the App settings, which replaces the old encrypted token with a new one (shown once). The Trigger Token is invalidated when the App is soft-deleted.

### 12. UI placement

The trigger button and backup history table live on the App detail page (`/apps/$appId`), as a new section below the existing App Keys section. The layout is:

```
AppInfoSection (logo, name, status, URL, tags)
App Keys (create button + DataTable)
Backups (trigger button + DataTable)
```

### 13. Trigger modal flow

When the operator clicks "Trigger Backup", a modal/dialog opens showing:

- The App's default Storage Target (pre-selected, with status badge)
- A dropdown to override the Storage Target (listing all active, non-deleted targets)
- A "Trigger" button that sends the request

On success, the modal closes and the backup history table refreshes with the new `triggered` record. On failure (App unreachable, token rejected, active job exists), an error is shown inline.

### 14. Backup history DataTable columns

| Column | Content |
|---|---|
| Status | Badge: `triggered`, `in_progress`, `success`, `failed`, `rejected` |
| Trigger | Badge: `Manual` or `Self` |
| Storage Target | Name of the target |
| Triggered At | Relative time with full datetime on hover |
| Duration | Formatted duration, blank if not completed |
| Size | Formatted byte size, blank if not completed |
| Error | Truncated error message (expandable), blank if success |

Row action: for `failed`/`rejected` jobs, a "Retry" button that triggers a new backup with the same Storage Target.

### 15. New API endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/backup-jobs/trigger` | Session (requireAuth) | Operator triggers a backup on an App |
| `GET` | `/api/backup-jobs?app_id=:id` | Session (requireAuth) | List backup jobs for an App |
| `GET` | `/api/storage-targets/:id/credentials` | App Key (requireAppKey) | App fetches unmasked credentials for a Storage Target |
| `POST` | `/api/backup-jobs/:id/result` | App Key (requireAppKey) | App reports backup result (callback) |
| `POST` | `/api/backup-jobs/report` | App Key (requireAppKey) | App self-reports a completed backup |

### 16. Two-layer convention (ADR-0003)

All new endpoints follow the existing routes → services convention. A `backup-jobs-service` handles domain logic. A `trigger-sender` module handles the outbound HTTP call to the App (injectable for testing). Route files own HTTP concerns; services are pure functions.

### 17. Dual validation schemas (ADR-0006)

New Zod schemas follow the dual-schema convention: backend schemas use `snake_case` (for API payloads), frontend schemas use `camelCase` (for form validation). Separate schemas for trigger, callback, and self-report payloads.

## Testing Decisions

### What makes a good test

Tests verify external behavior, not implementation details. Route tests assert HTTP status codes, response shapes, and database side effects. Service tests assert return values and state transitions. Frontend tests assert rendered elements and user interactions.

### Backend route-level tests (Supertest + buildApp)

Following the existing pattern in `storage-targets-routes.test.ts` and `apps-routes.test.ts`:

- Auth guards: unauthenticated requests return 401, wrong auth type returns 401/403
- `POST /api/backup-jobs/trigger`: creates a backup_jobs record, sends webhook to App (mocked), returns 201 with job data. Rejects when App has active job. Rejects when App has no default Storage Target and none selected. Rejects when selected Storage Target is soft-deleted.
- `GET /api/backup-jobs`: returns list filtered by app_id, excludes jobs for soft-deleted Apps (unless explicitly requested)
- `GET /api/storage-targets/:id/credentials`: returns unmasked credentials when authenticated with valid App Key. Returns 403 with masked credentials or invalid App Key. Returns 404 for soft-deleted targets.
- `POST /api/backup-jobs/:id/result`: updates status to success/failed, records duration/size/error. Rejects invalid status transitions.
- `POST /api/backup-jobs/report`: creates a self-reported backup_jobs record. Rejects unregistered Storage Target IDs.

### Backend service-level tests

Following the existing pattern in `storage-targets-service.test.ts` and `app-keys-service.test.ts`:

- Trigger Token: generation, encryption, decryption, validation (hash comparison)
- Backup job creation: happy path, concurrency guard (reject when active job exists)
- Status transitions: valid transitions (`triggered` → `in_progress` → `success`/`failed`), invalid transitions rejected
- Credential decryption: returns unmasked values, handles each Storage Target type
- Soft-delete interaction: backup jobs preserved when App is soft-deleted

### Outbound HTTP seam (new)

The monitoring system makes an outbound HTTP call to the App — the first time the backend does this. A `trigger-sender` module wraps this call and is injectable for testing. Tests mock three scenarios:

- App returns 200 → job status set to `triggered`
- App returns non-200 → job status set to `rejected`, error_message recorded
- App unreachable (network error) → job status set to `rejected`, error_message recorded

### Frontend route-level tests

Following the existing pattern in `-$appId.test.tsx`:

- App detail page renders the Backups section with trigger button and history table
- Trigger modal opens on button click, shows default Storage Target with status badge
- Override dropdown lists active Storage Targets
- Trigger button calls the API and refreshes the table
- Backup history table renders correct columns, status badges, and "Retry" action on failed jobs
- Empty state shown when no backup jobs exist

### Frontend service-level tests

Following the existing pattern in `storage-targets-api.test.ts`:

- `triggerBackup()`: sends correct payload, handles errors
- `listBackupJobs()`: fetches and maps response correctly

## Out of Scope

- **Scheduled/automated triggers** — cron-based or interval-based automatic triggering is not included. Only manual triggers from the dashboard.
- **Timeout detection** — no background job to detect stale backup jobs stuck in `triggered` or `in_progress`. Can be added later.
- **Backup artifact storage** — the monitoring system does not store backup files, logs, or artifacts. It only records metadata.
- **App-side implementation** — the monitored App's implementation of the `/api/backup/trigger` endpoint, credential fetching, and upload logic is outside this project's scope.
- **Multi-target backups** — a single backup job targets exactly one Storage Target. Backing up to multiple targets simultaneously is not supported.
- **Backup file verification** — the system trusts the App's self-reported success/failure. No independent verification that the uploaded data is intact.
- **Real-time updates** — the backup history table does not use WebSockets or server-sent events for live updates. The operator sees new results on page refresh or via toast notification.
- **Bulk trigger** — triggering backups on multiple Apps at once is not supported.

## Further Notes

- The outbound HTTP call to the App is the first time the backend acts as an HTTP client rather than just a server. This introduces a new dependency on an HTTP client library (or Node's built-in `fetch`) and error handling for network failures.
- The Trigger Token encrypted-at-rest approach requires careful key management. The `BETTER_AUTH_SECRET` is already available as an environment variable and is used by Better Auth for its own encryption needs.
- The `backup_jobs` table uses TEXT for datetime columns (ISO 8601 strings), consistent with the existing SQLite convention in the codebase where `created_at` and `updated_at` are stored as ISO strings.
- The credential fetch endpoint (`GET /api/storage-targets/:id/credentials`) returns unmasked secrets. This is a high-sensitivity endpoint — it is App Key-authenticated and should be logged for audit purposes. The existing `requireAppKey` middleware (ADR-0004) already validates the App Key and checks App status, providing the right access gate.
- The concurrency guard (one active job per App) should be enforced at the service level with a database query, not just the route level, to prevent race conditions.

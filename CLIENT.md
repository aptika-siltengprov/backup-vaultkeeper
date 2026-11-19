# Client App Integration Guide

This guide explains how client applications integrate with **MeeAtWork** to receive backup triggers, fetch job-bound storage credentials, upload backup archives, send heartbeats, and report completion.

---

## Configuration

Client apps must construct **all** manager API URLs exclusively from a configured base URL environment variable:

```env
BACKUP_MONITOR_URL=https://manager.example.com
BACKUP_KEY=bk_live_...
TRIGGER_TOKEN=trig_...
```

> **Important:** Outbound triggers from the manager do **not** include a `callback_url`. Always build API URLs from `BACKUP_MONITOR_URL`.

---

## Trigger & Job Lifecycle

### 1. Receive Outbound Trigger

The manager sends an HTTP `POST` to your app's trigger endpoint (`/api/backup/trigger`):

```json
{
  "job_id": "bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a",
  "storage_target_id": 3
}
```

- Verify the `Authorization: Bearer <TRIGGER_TOKEN>` header against your configured `TRIGGER_TOKEN`.
- Return `202 Accepted` quickly and run the backup asynchronously.

### 2. Start the Job (`/start`)

Before fetching credentials or uploading, transition the job to `in_progress`:

- **Manager-triggered job:** The job starts in `triggered` status and automatically transitions to `in_progress` when you call `/credentials` (for S3) or `PUT /api/backup-jobs/<job_id>/upload` (for `local`).
- **Self-initiated (client-scheduled) job:** `POST <BACKUP_MONITOR_URL>/api/backup-jobs/start` with `{ "storage_target_id": <id> }` (optional; uses Project default if omitted).

> **Note:** The legacy `POST /api/backup-jobs/report` endpoint is retired (`410 Gone`). Use `POST /api/backup-jobs/start` for self-initiated jobs and `POST /api/backup-jobs/<job_id>/result` to report completion.

### 3. Fetch Job-Bound Credentials (`/credentials`)

Fetch unmasked credentials for the active job:

```http
GET <BACKUP_MONITOR_URL>/api/storage-targets/<storage_target_id>/credentials?job_id=<job_id>
Authorization: Bearer <BACKUP_KEY>
```

Credentials are **job-bound**: the job must belong to your Project, be in `in_progress` status, and match `storage_target_id`.

### 4. Upload the Backup Archive

Use the `<project_id>/<job_id>/` prefix when naming objects/files in remote storage:

- **S3 targets:** Upload directly to the target using the credentials returned in Step 3 under `<project_id>/<job_id>/<file_name>`.
- **Local targets:** Stream the archive directly to the manager:
  ```http
  PUT <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/upload?file_name=<filename>
  Authorization: Bearer <BACKUP_KEY>
  Content-Type: application/octet-stream
  ```
  (You may also pass `X-File-Name: <filename>` instead of the `file_name` query parameter.)

### 5. Send Heartbeats (`/heartbeat`)

For long-running backups, renew the job lease periodically:

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/heartbeat
Authorization: Bearer <BACKUP_KEY>
```

### 6. Report Completion (`/result`)

When the backup finishes, report the outcome:

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/result
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json

{
  "status": "success",
  "bytes_uploaded": 1048576,
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "file_name": "backup.tar.gz"
}
```

- `bytes_uploaded` is **required** on completion.
- `sha256` is **optional** (verified server-side when provided).
- On failure, send `"status": "failed"` with `"error_message"`.
- **Idempotent retries:** Retrying `POST /api/backup-jobs/:id/result` for an already-terminal job (`success`, `failed`, or `rejected`) returns `200 OK` with the existing job record if `status`, `file_name`, `bytes_uploaded`, `sha256`, and `error_message` match the persisted job; conflicting payloads return `409 Conflict` without modifying the record.

---

## Schedules & Timezones

All cron schedules configured in MeeAtWork are evaluated in **UTC**.

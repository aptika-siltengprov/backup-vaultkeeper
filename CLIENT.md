# Client App Integration Guide

This guide explains how client applications integrate with **MeeAtWork** to receive backup triggers, request short-lived S3 Upload Grants, upload backup archives, send heartbeats, and report completion.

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

Before requesting an Upload Grant or uploading, transition the job to `in_progress`:

- **Manager-triggered job:** The job starts in `triggered` status and automatically transitions to `in_progress` when you call `POST /api/backup-jobs/<job_id>/upload-url` (for S3) or `PUT /api/backup-jobs/<job_id>/upload` (for `local`).
- **Self-initiated (client-scheduled) job:** `POST <BACKUP_MONITOR_URL>/api/backup-jobs/start` with `{ "storage_target_id": <id> }` (optional; uses Project default if omitted).

> **Note:** The legacy `POST /api/backup-jobs/report` and `GET /api/storage-targets/<id>/credentials` endpoints are retired (`410 Gone`).

### 3. Request an S3 Upload Grant (`/upload-url`)

For **S3 targets**, request a short-lived, job-scoped presigned `PUT` URL instead of raw credentials:

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/upload-url
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json

{
  "file_name": "backup.tar.gz",
  "content_type": "application/gzip",
  "content_length": 1048576,
  "sha256": "<64-char-hex-sha256>"
}
```

The response returns `{ upload_url, method: "PUT", file_path, expires_at, required_headers }`. `content_type`, `content_length`, and `sha256` are optional; when provided, they are bound into the signed request and echoed in `required_headers` (with `sha256` encoded as base64 `x-amz-checksum-sha256`).

### 4. Upload the Backup Archive

- **S3 targets:** `PUT` the archive directly to `upload_url` returned in Step 3, including all headers from `required_headers`. The object is scoped to `<s3_path>/<project_id>/<job_id>/<file_name>`.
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
- `sha256` is **required** when `status` is `"success"` (64-character hex string, verified server-side).
- On failure, send `"status": "failed"` with `"error_message"`.
- **Idempotent retries:** Retrying `POST /api/backup-jobs/:id/result` for an already-terminal job (`success`, `failed`, or `rejected`) returns `200 OK` with the existing job record if `status`, `file_name`, `bytes_uploaded`, `sha256`, and `error_message` match the persisted job; conflicting payloads return `409 Conflict` without modifying the record.

---

## Schedules & Timezones

All cron schedules configured in MeeAtWork are evaluated in **UTC**.

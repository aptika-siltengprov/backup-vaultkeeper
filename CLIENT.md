# Client-Side Integration Guide

To connect a self-hosted service to a **Project** in MeeAtWork's backup manager, your service can either:
1. **Respond to inbound Triggers** (manual or cron-scheduled by MeeAtWork): expose `POST /api/backup/trigger`, fetch Storage Target credentials, upload the backup archive, and report the result.
2. **Self-report backups** (run on your own internal schedule): optionally fetch Storage Target credentials, upload the backup archive, and report the completed run to `POST /api/backup-jobs/report`.

---

## 1. Project Setup & Environment Variables

In the MeeAtWork dashboard, open your Project in **Project Hub → Backups**:

1. **Create a Backup Key** (**Keys** sub-tab → **Create Key**): Generates a labeled Backup Key (`mw_...`, shown once) used by your service to authenticate requests to MeeAtWork.
2. **Configure Backup** (**Configure Backup** button, required for inbound Triggers): Set your service's base **Webhook URL** (e.g., `https://my-service.example.com`), **Default Storage Target**, and optional cron schedules. Saving a Webhook URL for the first time generates a **Trigger Token** (`tr_...`, shown once). You can also generate or regenerate the Trigger Token at any time from the **Keys** sub-tab.

Configure your service with these credentials:

```ini
BACKUP_MANAGER_URL=https://manager.example.com
BACKUP_KEY=mw_...                  # Project Backup Key (shown once)
BACKUP_TRIGGER_TOKEN=tr_...        # Project Trigger Token (shown once; required for inbound Triggers)
```

> **Note on Archived Projects:** If a Project is archived in MeeAtWork, all Backup Key authentication requests return `403 Forbidden` (`{"error": "Project is archived"}`), in-flight Backup Jobs are marked `rejected`, and scheduled runs are paused until the Project is restored.

---

## 2. Implement `POST /api/backup/trigger`

When a backup is triggered manually or by a Project's **Backup Schedule**, MeeAtWork sends an HTTP `POST` request to `<project.url>/api/backup/trigger`.

> **Note:** Configure the Project's **Webhook URL** in MeeAtWork as the base URL (e.g., `https://my-service.example.com`), **not** including `/api/backup/trigger` — MeeAtWork appends `/api/backup/trigger` automatically. In production, private/loopback IP ranges are blocked by the SSRF guard.

### Request Headers

```http
Authorization: Bearer <BACKUP_TRIGGER_TOKEN>
Content-Type: application/json
```

### Request Payload

```json
{
  "job_id": "bk_8ea2f35...",
  "callback_url": "https://manager.example.com/api/backup-jobs/bk_8ea2f35.../result",
  "storage_target_id": 1
}
```

The `storage_target_id` tells your service which Storage Target's credentials to fetch in Step 3. Always use this value rather than hardcoding a target ID, as operators can override the Default Storage Target per manual Trigger.

### Client Behavior

1. **Validate Authorization** — Compare the `Bearer` token with your `BACKUP_TRIGGER_TOKEN`. Reject with `401 Unauthorized` if it does not match.
2. **Respond Immediately (No Redirects)** — Return a `2xx` status (`200 OK` or `202 Accepted`) within **10 seconds**. Redirects (`3xx`), non-`2xx` responses, or timeouts cause MeeAtWork to mark the Backup Job `rejected`.
3. **Launch Background Worker** — Start the backup asynchronously and fetch Storage Target credentials (Step 3) within **30 seconds** of the trigger. Jobs remaining in `triggered` status past 30 seconds expire as `rejected` (`Job timed out`) when the next job check runs. Only one active Backup Job (`triggered` or `in_progress`) is allowed per Project at a time.

---

## 3. Fetch Storage Target Credentials (Background Worker)

Request unmasked credentials from MeeAtWork using the `storage_target_id` from the trigger payload.

### Request

```http
GET <BACKUP_MANAGER_URL>/api/storage-targets/<storage_target_id>/credentials?job_id=<job_id>
Authorization: Bearer <BACKUP_KEY>
```

- **With `job_id` (Triggered flow):** Validates that the Backup Job belongs to your Project, matches `storage_target_id`, and is not in a terminal state (`success`, `failed`, or `rejected`), then transitions the job from `triggered` to `in_progress` and sets `started_at`.
- **Without `job_id` (Self-reported flow):** Returns the Storage Target credentials without modifying job state.

### Response: Local

```json
{
  "id": 1,
  "name": "Local Backups",
  "type": "local",
  "status": "active",
  "description": null,
  "local_path": "/var/data/backups",
  "created_at": "2026-06-23T02:00:00.000Z",
  "updated_at": "2026-06-23T02:00:00.000Z",
  "deleted_at": null
}
```

### Response: S3

```json
{
  "id": 2,
  "name": "Production S3",
  "type": "s3",
  "status": "active",
  "description": null,
  "s3_endpoint": "https://s3.us-east-1.amazonaws.com",
  "s3_region": "us-east-1",
  "s3_bucket": "my-app-backups",
  "s3_access_key": "AKIA...",
  "s3_secret_key": "SECRET_KEY_GOES_HERE",
  "s3_path": "prod-backups",
  "created_at": "2026-06-23T02:00:00.000Z",
  "updated_at": "2026-06-23T02:00:00.000Z",
  "deleted_at": null
}
```

### Response: SFTP

```json
{
  "id": 3,
  "name": "Offsite SFTP",
  "type": "sftp",
  "status": "active",
  "description": null,
  "sftp_host": "sftp.example.com",
  "sftp_port": 22,
  "sftp_username": "backup_user",
  "sftp_password": "sftp_password_value",
  "sftp_private_key": "-----BEGIN OPENSSH PRIVATE KEY-----\n...",
  "sftp_path": "/home/backup_user/uploads",
  "created_at": "2026-06-23T02:00:00.000Z",
  "updated_at": "2026-06-23T02:00:00.000Z",
  "deleted_at": null
}
```

---

## 4. Upload and Report Result

1. Create the backup artifact (e.g., database dump, archive).
2. Upload the file to the Storage Target inside its configured base directory (`local_path`, `s3_path` within `s3_bucket`, or `sftp_path`).
3. `POST` the result to the `callback_url` (`POST <BACKUP_MANAGER_URL>/api/backup-jobs/<job_id>/result`). The job must currently be in `in_progress` status (having called Step 3 with `job_id`).

### Request Headers

```http
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json
```

### Report Success

```json
{
  "status": "success",
  "bytes_uploaded": 52428800,
  "duration_seconds": 32.5,
  "file_name": "prod-db-2026-06-23.sql.gz",
  "file_path": "proj-1/bk_xxx/prod-db-2026-06-23.sql.gz"
}
```

#### File Path & Verification Rules

- **`file_path` must be relative** to the Storage Target's base path (`local_path`, `s3_path`, or `sftp_path`). Do **not** start `file_path` with `/` or include `..` traversal segments — MeeAtWork resolves `<base_path>/<file_path>` and rejects absolute or traversal paths with `400 Bad Request`.
- **Download & Backup File Verification:** Providing `file_path` (and `file_name`) enables file downloads in the UI and allows manual or scheduled **Backup File Verification**.
- **Size Integrity Check:** When `bytes_uploaded` is reported, Backup File Verification checks both that the file exists on the Storage Target and that its size on the target exactly matches `bytes_uploaded`.

### Report Failure

When `status` is `"failed"`, `error_message` is **required** (non-empty string):

```json
{
  "status": "failed",
  "error_message": "S3 Upload failed: Connection reset by peer"
}
```

---

## 5. Self-Reported Backups (Internal Cron)

If your service runs backups on its own schedule without inbound Triggers from MeeAtWork, it only needs a **Backup Key** (no Webhook URL or Trigger Token required).

1. *(Optional)* Fetch credentials via `GET <BACKUP_MANAGER_URL>/api/storage-targets/<storage_target_id>/credentials` with `Authorization: Bearer <BACKUP_KEY>`.
2. Upload the backup file to the Storage Target.
3. Report the completed job directly (`201 Created`):

### Request

```http
POST <BACKUP_MANAGER_URL>/api/backup-jobs/report
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json
```

### Payload

```json
{
  "storage_target_id": 1,
  "status": "success",
  "bytes_uploaded": 4512000,
  "duration_seconds": 15,
  "error_message": null,
  "file_name": "nightly-dump.sql.gz",
  "file_path": "cron/proj-1/nightly-dump.sql.gz"
}
```

- `storage_target_id` must reference an `active`, non-deleted Storage Target.
- If `status` is `"failed"`, `error_message` must be a non-empty string.

---

## 6. Downloading & Verifying Backup Files (Operator API)

Jobs recorded with a relative `file_path` can be downloaded or verified by authenticated operators via the MeeAtWork UI or API. Files stream directly through MeeAtWork from the underlying Storage Target (`local`, `s3`, or `sftp`).

### Download Backup File

```http
GET <BACKUP_MANAGER_URL>/api/backup-jobs/<job_id>/download
Cookie: <session_cookie>
```

Returns a binary stream with `Content-Disposition: attachment; filename="<file_name>"` (falls back to `backup-<job_id>` if `file_name` was omitted).

### Verify Backup File

```http
POST <BACKUP_MANAGER_URL>/api/backup-jobs/<job_id>/verify
Cookie: <session_cookie>
```

Stats `<base_path>/<file_path>` on the Storage Target, verifies that `file_size_on_target` matches `bytes_uploaded` (when recorded), and stores a verification record (`201 Created`).

| Status | Meaning |
|---|---|
| `400` | Invalid path traversal, job not `success` (for verify), or missing `file_path` |
| `401` | Not authenticated |
| `404` | Job not found, Storage Target not found, or no file recorded |

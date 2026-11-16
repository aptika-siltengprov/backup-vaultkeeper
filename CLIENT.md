# Client-Side Integration Guide

To connect a self-hosted App to the backup manager, your App must implement an inbound trigger endpoint, fetch storage credentials, perform the backup, and report results back.

## 1. Environment Variables

Configure your App with credentials from the manager dashboard:

```ini
BACKUP_MANAGER_URL=https://manager.example.com
BACKUP_APP_KEY=mw_...              # Generated Backup Key (shown once)
BACKUP_TRIGGER_TOKEN=tr_...        # Generated Trigger Token (shown once)
```

## 2. Implement `POST /api/backup/trigger`

Your App must expose a public HTTP POST endpoint at `/api/backup/trigger`.

### Request Headers

```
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

The `storage_target_id` tells your client which target's credentials to fetch next. Use this value — do not hardcode a target ID.

### Client Behavior

1. **Validate Authorization** — Compare the `Bearer` token with your `BACKUP_TRIGGER_TOKEN`. Reject with `401 Unauthorized` if it doesn't match.
2. **Respond Immediately** — Return `200 OK` (or `202 Accepted`) within **10 seconds**. If you don't respond in time, the job is marked `rejected`.
3. **Launch Background Process** — Kick off the backup worker asynchronously, passing `job_id` and `callback_url`.

---

## 3. Fetch Storage Target Credentials (Background Worker)

Request credentials from the manager using the `storage_target_id` from the trigger.

### Request

```
GET <BACKUP_MANAGER_URL>/api/storage-targets/<storage_target_id>/credentials?job_id=<job_id>
Authorization: Bearer <BACKUP_APP_KEY>
```

Passing `job_id` transitions the job from `triggered` to `in_progress` and sets `started_at`.

### Response: Local

```json
{
  "type": "local",
  "local_path": "/var/data/backups"
}
```

### Response: S3

```json
{
  "type": "s3",
  "s3_endpoint": "https://s3.us-east-1.amazonaws.com",
  "s3_region": "us-east-1",
  "s3_bucket": "my-app-backups",
  "s3_access_key": "AKIA...",
  "s3_secret_key": "SECRET_KEY_GOES_HERE",
  "s3_path": "prod-backups"
}
```

### Response: SFTP

```json
{
  "type": "sftp",
  "sftp_host": "sftp.example.com",
  "sftp_port": 22,
  "sftp_username": "backup_user",
  "sftp_password": "sftp_password_value",
  "sftp_private_key": "-----BEGIN OPENSSH PRIVATE KEY-----\n...",
  "sftp_path": "/home/backup_user/uploads"
}
```

---

## 4. Upload and Report Result

1. Perform the backup (e.g., database dump, tarball).
2. Upload to the target destination using credentials from Step 3.
3. POST the result to the `callback_url` from the trigger.

### Request Headers

```
Authorization: Bearer <BACKUP_APP_KEY>
Content-Type: application/json
```

### Report Success

```json
{
  "status": "success",
  "bytes_uploaded": 52428800,
  "duration_seconds": 32,
  "file_name": "prod-db-2026-06-23.sql.gz",
  "file_path": "app-1/bk_xxx/prod-db-2026-06-23.sql.gz"
}
```

Providing `file_name` and `file_path` enables the **Download** button in the manager UI and the download API. Both fields must be present.

### Report Failure

```json
{
  "status": "failed",
  "error_message": "S3 Upload failed: Connection reset by peer"
}
```

---

## 5. Self-Reported Backups (e.g., internal cron)

If your App runs its own backups (local cron, etc.) and wants them recorded on the manager, report directly:

### Request

```
POST <BACKUP_MANAGER_URL>/api/backup-jobs/report
Authorization: Bearer <BACKUP_APP_KEY>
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
  "file_path": "cron/app-1/nightly-dump.sql.gz"
}
```

---

## 6. Downloading Backup Files

Jobs reported with `file_name` and `file_path` can be downloaded from the manager. The file streams directly from the original storage target (local, S3, or SFTP) — backend credentials are never exposed to your client.

### Via API

```
GET <BACKUP_MANAGER_URL>/api/backup-jobs/<job_id>/download
Cookie: <session_cookie>
```

Returns a binary stream with `Content-Disposition: attachment; filename="..."`.

| Status | Meaning |
|---|---|
| `401` | Not authenticated |
| `404` | Job not found or no file recorded |

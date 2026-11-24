# Client App Integration Guide

This guide explains how client applications integrate with **MeeAtWork** to receive backup triggers or self-initiate Backup Jobs, upload backup archives (via short-lived S3 Upload Grants or direct local streaming), maintain job leases with heartbeats, and report completion for server-side verification.

---

## Configuration

Client apps must construct **all** manager API URLs exclusively from a configured base URL environment variable:

```env
BACKUP_MONITOR_URL=https://manager.example.com
BACKUP_KEY=mw_...
TRIGGER_TOKEN=trig_...
```

- `BACKUP_MONITOR_URL`: Base URL of the MeeAtWork backend.
- `BACKUP_KEY`: Project-scoped secret token (`mw_...`) sent as `Authorization: Bearer <BACKUP_KEY>` on all client-to-manager API requests.
- `TRIGGER_TOKEN`: Project-scoped secret token (`trig_...`) used to authenticate inbound trigger requests from the manager.

> **Important:** Outbound triggers from the manager do **not** include a `callback_url`. Always build API URLs from `BACKUP_MONITOR_URL`.

---

## Backup Flow Overview

Every Backup Job belongs to a single **Project** and **Storage Target**, and only **one active Backup Job** (`triggered` or `in_progress`) is allowed per Project at a time.

### Job State Machine

```
[Manager Trigger] ──▶ triggered ──(heartbeat / upload-url / upload within 30s)──▶ in_progress ──▶ success
                          │                                                            │
                          ├──(trigger HTTP error / cancel)──▶ rejected                 ├──(failure / lease expired / verification failed)──▶ failed
                          └──(30s timeout or /result failed)──▶ failed

[Self-Initiated /start] ────────────────────────────────────────────────────────▶ in_progress ──▶ success | failed
```

### End-to-End Sequence

```mermaid
sequenceDiagram
    autonumber
    participant M as MeeAtWork Manager
    participant C as Client App
    participant S as S3 Storage Target

    alt Manager-Triggered Backup
        M->>C: POST /api/backup/trigger (Bearer TRIGGER_TOKEN)
        C-->>M: 202 Accepted
        Note over M,C: Job is "triggered" (must transition within 30s)
        C->>M: POST /api/backup-jobs/:id/heartbeat (Bearer BACKUP_KEY)
        Note over M: Transitions triggered -> in_progress & starts lease
        M-->>C: 200 OK (job in_progress with active lease)
    else Self-Initiated Backup
        C->>M: POST /api/backup-jobs/start (Bearer BACKUP_KEY)
        M-->>C: 201 Created { job_id, storage_target_id, path_prefix }
        Note over M,C: Job is "in_progress" with active lease
    end

    Note over C: Create archive & compute byte size + SHA-256

    opt Long-running backup (before or during upload)
        C->>M: POST /api/backup-jobs/:id/heartbeat (Bearer BACKUP_KEY)
        M-->>C: 200 OK (lease extended)
    end

    alt S3 Storage Target
        C->>M: POST /api/backup-jobs/:id/upload-url (Bearer BACKUP_KEY)
        M-->>C: 200 OK { upload_url, method, file_path, expires_at, required_headers }
        C->>S: PUT upload_url (with required_headers, no BACKUP_KEY)
        S-->>C: 200 OK
    else Local Storage Target
        C->>M: PUT /api/backup-jobs/:id/upload?file_name=... (Bearer BACKUP_KEY)
        Note over M: Streams archive to disk
        M-->>C: 200 OK { file_path, bytes_uploaded, sha256 }
    end

    C->>M: POST /api/backup-jobs/:id/result (Bearer BACKUP_KEY)
    Note over M: Verifies file existence, size, and SHA-256 on target
    M-->>C: 200 OK (job status: success or failed)
```

---

## Step-by-Step Integration

### 1. Initiate or Receive a Backup Job

#### Option A: Manager-Triggered Backup (Manual or Scheduled)

When an operator or Backup Schedule triggers a backup, the manager sends an HTTP `POST` to your app's trigger endpoint (`<project_url>/api/backup/trigger`):

```json
{
  "job_id": "bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a",
  "storage_target_id": 3
}
```

- Verify the `Authorization: Bearer <TRIGGER_TOKEN>` header against your configured `TRIGGER_TOKEN`.
- Return `202 Accepted` (or any `2xx`) within **10 seconds** and do **not** return a `3xx` redirect (redirects are treated as trigger failures).
- Run the backup asynchronously.
- **30-second startup window:** The job starts in `triggered` status and **must** transition to `in_progress` within **30 seconds** by calling `POST /api/backup-jobs/<job_id>/heartbeat` before creating the archive (or by calling `/upload-url` / `/upload` directly if streaming or finishing within 30s). If 30 seconds elapse without any of these calls, the manager sweeps the job to `failed` (`Job timed out`, `failure_reason: "startup_timeout"`).

#### Option B: Self-Initiated Backup (Client-Scheduled)

When your client app initiates a backup on its own schedule, call `/start`:

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/start
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json
Idempotency-Key: <optional-key>

{
  "storage_target_id": 3
}
```

- `storage_target_id` is optional; if omitted, the Project's **Default Storage Target** is used.
- `Idempotency-Key` (optional header, 1–128 printable ASCII characters): If a network error drops the `201` response, retrying `/start` with the same `Idempotency-Key` and resolved `storage_target_id` while the job is still `in_progress` replays `201 Created` with the existing job payload. Reusing the key with a different `storage_target_id` or after the job reaches a terminal state returns `409 Conflict` with `{ "job_id": "..." }`.
- Returns `201 Created`:
  ```json
  {
    "job_id": "bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a",
    "storage_target_id": 3,
    "path_prefix": "12/bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a/"
  }
  ```
- The job is created directly in `in_progress` status with an initial lease.
- Returns `409 Conflict` with `{ "status": "error", "message": "...", "job_id": "<active_job_id>" }` if the Project already has an active (`triggered` or `in_progress`) Backup Job.

#### Option C: Discover an Active Backup Job (`/active`)

If a client restarts after a crash or lost response, it can query whether the Project currently has an active (`triggered` or `in_progress`) Backup Job:

```http
GET <BACKUP_MONITOR_URL>/api/backup-jobs/active
Authorization: Bearer <BACKUP_KEY>
```

- Sweeps any expired jobs first, then returns:
  - `200 OK` if an active job exists:
    ```json
    {
      "job_id": "bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a",
      "status": "in_progress",
      "storage_target_id": 3,
      "path_prefix": "12/bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a/",
      "triggered_by": "self",
      "triggered_at": "2026-11-20T00:05:00.000Z",
      "started_at": "2026-11-20T00:05:00.000Z",
      "lease_expires_at": "2026-11-20T00:35:00.000Z"
    }
    ```
  - `204 No Content` if no active job exists.

---

### 2. Prepare the Archive & File Name

- `file_name` must be a valid basename (no `/`, `\`, `..`, `.`, or null bytes).
- For **S3 targets**, compute the archive's exact byte size (`bytes_uploaded`) and 64-character hex **SHA-256** digest (`sha256`) before reporting completion.
- For **local targets**, compute the SHA-256 locally and send it in the `X-Content-SHA256` header on `PUT /api/backup-jobs/:id/upload` so the manager verifies transfer integrity immediately (avoid relying solely on reading `sha256` back from the `/upload` response).

---

### 3. Upload the Backup Archive

> **Note:** Currently supported Storage Target types are `s3` and `local`. `sftp` targets are disabled.

#### Path A: S3 Storage Targets (Upload Grant)

Client apps never receive raw S3 credentials. Instead, request a short-lived, job-scoped **Upload Grant** (`PUT` presigned URL):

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

- `file_name` is **required**. `content_type`, `content_length`, and `sha256` are **optional**; when provided, they are bound into the presigned request and returned in `required_headers` (with `sha256` base64-encoded as `x-amz-checksum-sha256`). Passing `sha256` and `content_length` is **strongly recommended** so S3 enforces the digest on upload and `/result` verifies in O(1) via `HeadObject` without downloading the object.
- If the job was in `triggered` status, this call transitions it to `in_progress` and starts the job lease.
- Response (`200 OK`):
  ```json
  {
    "upload_url": "https://s3.example.com/...",
    "method": "PUT",
    "file_path": "12/bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a/backup.tar.gz",
    "expires_at": "2026-11-20T00:35:00.000Z",
    "required_headers": {
      "Content-Type": "application/gzip",
      "Content-Length": "1048576",
      "x-amz-checksum-sha256": "..."
    }
  }
  ```
- **TTL:** The presigned URL expires at `min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)` (default max `900` seconds / 15 minutes). If it expires before the upload starts, call `/upload-url` again while the job lease is active.
- **Upload:** Send an HTTP `PUT` with the archive body directly to `upload_url`, including every header in `required_headers`. Do **not** include `Authorization: Bearer <BACKUP_KEY>` on the S3 request.
- The object is stored at `<s3_path>/<project_id>/<job_id>/<file_name>` (or `<project_id>/<job_id>/<file_name>` if `s3_path` is empty).

#### Path A2: S3 Storage Targets (Multipart Upload & Streaming)

Use **Multipart Upload** when uploading objects larger than S3's 5 GiB single-`PUT` limit, streaming unknown-length pipes (`pg_dump | gzip`) without staging to local disk, or needing per-part retries on unreliable networks.

> **5 MiB Minimum Part Size:** S3 requires every part **except the final part** to be at least **5 MiB (`5,242,880` bytes)**. Buffer at least 8–64 MiB per part when streaming.

1. **Initiate Multipart Upload** (at most one `open` upload per job; transitions `triggered` → `in_progress` and starts lease; idempotent `200 OK` if re-initiated with the same `file_name`, `409 Conflict` if a different `file_name` is already `open`):
   ```http
   POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/multipart-uploads
   Authorization: Bearer <BACKUP_KEY>
   Content-Type: application/json

   {
     "file_name": "db.sql.gz",
     "content_type": "application/gzip"
   }
   ```
   Response (`201 Created` or `200 OK`): `{ "upload_id": "550e8400-e29b-41d4-a716-446655440000", "file_path": "...", "status": "open" }`.

2. **Request Per-Part Upload Grants** (1–100 unique part numbers in `1..10000`; TTL is clamped to `min(BACKUP_PRESIGNED_URL_TTL_SECONDS, remaining_lease_seconds)`):
   ```http
   POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/multipart-uploads/<upload_id>/parts
   Authorization: Bearer <BACKUP_KEY>
   Content-Type: application/json

   {
     "part_numbers": [1]
   }
   ```
   Response (`200 OK`): `{ "upload_id": "550e8400-e29b-41d4-a716-446655440000", "expires_at": "...", "parts": [{ "part_number": 1, "upload_url": "https://...", "method": "PUT" }] }`.
   Upload each part with `PUT <upload_url>` (no `BACKUP_KEY` header) and capture the `ETag` response header. If a part fails or its URL expires, renew the job lease with `/heartbeat` if needed and re-request the same `part_number` to retry only that part. For high-throughput or very large uploads, batch `part_numbers` (up to 100 per call) to minimize API round-trips and stay well within per-Project rate limits.

3. **Complete Multipart Upload** (submits all `{ part_number, etag }` pairs):
   ```http
   POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/multipart-uploads/<upload_id>/complete
   Authorization: Bearer <BACKUP_KEY>
   Content-Type: application/json

   {
     "parts": [
       { "part_number": 1, "etag": "\"abc123...\"" },
       { "part_number": 2, "etag": "\"def456...\"" }
     ]
   }
   ```
   Response (`200 OK`): `{ "upload_id": "550e8400-e29b-41d4-a716-446655440000", "file_path": "...", "etag": "...", "bytes_uploaded": 16777216 }`.
   Safe to retry on transient network errors: if the upload is already `completed`, `/complete` replays `200 OK` with the stored `upload_id`, `file_path`, `etag`, and `bytes_uploaded`; if S3 already finalized the object (`NoSuchUpload` followed by `HeadObject` hit), the server recovers and returns `200 OK` (or `409 Conflict` if the upload no longer exists on S3).

4. **Explicit Abort on Local Failure** (discards S3 parts immediately; idempotent on `aborted`, `409 Conflict` on `completed`):
   ```http
   POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/multipart-uploads/<upload_id>/abort
   Authorization: Bearer <BACKUP_KEY>
   ```
   Cancelling a job, reporting `status: "failed"` to `/result`, or letting the job lease expire also triggers best-effort server-side `AbortMultipartUpload` cleanup.

5. **Report Completion (`/result`):** Call `POST /api/backup-jobs/<job_id>/result` with `status: "success"`, `file_name`, and `bytes_uploaded`. `sha256` is **optional** for completed multipart S3 jobs (if supplied, it is stored as metadata without triggering a full-object download). The manager verifies multipart S3 backups in **O(1)** via `HeadObject` (`ContentLength` + `ETag`).

##### Streaming `pg_dump | gzip` Example

```python
import logging, os, subprocess, threading, requests

BASE = os.environ["BACKUP_MONITOR_URL"]
HEADERS = {"Authorization": f"Bearer {os.environ['BACKUP_KEY']}"}
PART_SIZE = 16 * 1024 * 1024  # 16 MiB (>= 5 MiB S3 minimum for non-final parts)
API_TIMEOUT = (5, 30)
S3_TIMEOUT = (5, 120)
HEARTBEAT_INTERVAL_SECONDS = 300  # 5 minutes (lease default is 30 minutes)

job = requests.post(
    f"{BASE}/api/backup-jobs/start", headers=HEADERS, json={}, timeout=API_TIMEOUT
).json()
job_id = job["job_id"]
multipart_upload = requests.post(
    f"{BASE}/api/backup-jobs/{job_id}/multipart-uploads",
    headers=HEADERS,
    json={"file_name": "db.sql.gz", "content_type": "application/gzip"},
    timeout=API_TIMEOUT,
).json()
upload_id = multipart_upload["upload_id"]

stop_hb = threading.Event()
abort_err: list[str] = []


def heartbeat_loop() -> None:
    consecutive_failures = 0
    while not stop_hb.wait(HEARTBEAT_INTERVAL_SECONDS):
        try:
            res = requests.post(
                f"{BASE}/api/backup-jobs/{job_id}/heartbeat",
                headers=HEADERS,
                timeout=API_TIMEOUT,
            )
            if res.status_code == 409:
                abort_err.append("Heartbeat rejected with 409 (lease expired or job terminal)")
                stop_hb.set()
                return
            res.raise_for_status()
            consecutive_failures = 0
        except requests.RequestException as hb_exc:
            consecutive_failures += 1
            logging.warning("Heartbeat failed (%d/3): %s", consecutive_failures, hb_exc)
            if consecutive_failures >= 3:
                abort_err.append(f"Heartbeat failed 3 consecutive times: {hb_exc}")
                stop_hb.set()
                return


hb_thread = threading.Thread(target=heartbeat_loop, daemon=True)
hb_thread.start()

# Use bash -o pipefail so a pg_dump failure is not masked by gzip exiting 0
proc = subprocess.Popen(
    ["bash", "-o", "pipefail", "-c", 'pg_dump "$DATABASE_URL" | gzip -c'],
    stdout=subprocess.PIPE,
)
parts, total_bytes, part_num = [], 0, 1

try:
    assert proc.stdout is not None
    while True:
        if abort_err:
            proc.terminate()
            raise RuntimeError(abort_err[0])
        chunk = proc.stdout.read(PART_SIZE)
        if not chunk:
            break
        if abort_err:
            proc.terminate()
            raise RuntimeError(abort_err[0])
        grant = requests.post(
            f"{BASE}/api/backup-jobs/{job_id}/multipart-uploads/{upload_id}/parts",
            headers=HEADERS,
            json={"part_numbers": [part_num]},
            timeout=API_TIMEOUT,
        ).json()["parts"][0]
        put_res = requests.put(grant["upload_url"], data=chunk, timeout=S3_TIMEOUT)
        put_res.raise_for_status()
        parts.append({"part_number": part_num, "etag": put_res.headers["ETag"]})
        total_bytes += len(chunk)
        part_num += 1

    if proc.wait() != 0 or not parts:
        raise RuntimeError("pg_dump | gzip failed or produced empty output")

    requests.post(
        f"{BASE}/api/backup-jobs/{job_id}/multipart-uploads/{upload_id}/complete",
        headers=HEADERS,
        json={"parts": parts},
        timeout=API_TIMEOUT,
    ).raise_for_status()
    requests.post(
        f"{BASE}/api/backup-jobs/{job_id}/result",
        headers=HEADERS,
        json={"status": "success", "file_name": "db.sql.gz", "bytes_uploaded": total_bytes},
        timeout=API_TIMEOUT,
    ).raise_for_status()
except Exception as exc:
    logging.exception("Streaming backup failed for job %s", job_id)
    try:
        abort_res = requests.post(
            f"{BASE}/api/backup-jobs/{job_id}/multipart-uploads/{upload_id}/abort",
            headers=HEADERS,
            timeout=API_TIMEOUT,
        )
        if abort_res.status_code not in (200, 409):
            abort_res.raise_for_status()
    except Exception:
        logging.exception("Failed to abort multipart upload %s", upload_id)
    try:
        fail_res = requests.post(
            f"{BASE}/api/backup-jobs/{job_id}/result",
            headers=HEADERS,
            json={"status": "failed", "error_message": str(exc)},
            timeout=API_TIMEOUT,
        )
        if fail_res.status_code not in (200, 409):
            fail_res.raise_for_status()
    except Exception:
        logging.exception("Failed to report failure result for job %s", job_id)
    raise
finally:
    stop_hb.set()
    hb_thread.join(timeout=5)
```

#### Path B: Local Storage Targets (Direct Stream)

For `local` targets, stream the archive body directly to the manager:

```http
PUT <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/upload?file_name=backup.tar.gz
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/octet-stream
X-Content-SHA256: <optional-64-char-hex-sha256>
```

- You may pass the file name via the `file_name` query parameter or the `X-File-Name: <filename>` header.
- Pass `X-Content-SHA256` (optional 64-character hex SHA-256 digest) so the manager verifies the streamed bytes against your locally computed digest and rejects mismatches with `400 Bad Request` (cleaning up the partial file).
- If the job was in `triggered` status, this call transitions it to `in_progress` and starts the job lease.
- The manager streams the payload to `<local_path>/<project_id>/<job_id>/<file_name>` while computing its size and SHA-256 digest.
- Response (`200 OK`):
  ```json
  {
    "file_path": "12/bk_8ea2f35a1b2c3d4e5f6a7b8c9d0e1f2a/backup.tar.gz",
    "bytes_uploaded": 1048576,
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  }
  ```

---

### 4. Renew the Lease with Heartbeats (`/heartbeat`)

Every `in_progress` job has a lease (`BACKUP_JOB_LEASE_MINUTES`, default **30 minutes**) and a hard runtime cap (`BACKUP_JOB_MAX_RUNTIME_HOURS`, default **24 hours** from `started_at`). For long-running backups, renew the lease periodically (e.g., every 5–10 minutes):

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/heartbeat
Authorization: Bearer <BACKUP_KEY>
```

- Returns `200 OK` with the updated Backup Job record (including `lease_expires_at`). If the job was in `triggered` status (within the 30-second startup window), this call transitions it to `in_progress` and initializes its lease.
- Returns `409 Conflict` if the job is in a terminal state (`success`, `failed`, or `rejected`), or if its 30-second startup window or lease has already expired.
- If a lease expires or max runtime is exceeded, the manager sweeps the job to `failed` (`Job lease expired`, `failure_reason: "lease_expired"`).

---

### 5. Report Completion (`/result`)

When the backup finishes (or fails at any point after starting), report the outcome:

#### Success Payload

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/result
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json

{
  "status": "success",
  "bytes_uploaded": 1048576,
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "file_name": "backup.tar.gz",
  "duration_seconds": 12.4
}
```

- `bytes_uploaded`: **Required** (integer > 0).
- `sha256`: **Required** (64-character hex string) for single-PUT S3 and `local` Backup Jobs. **Optional** for Backup Jobs with a `completed` S3 Multipart Upload matching `file_name` (stored as metadata when provided).
- `file_name`: Valid basename of the uploaded file. Required so the manager can locate `<project_id>/<job_id>/<file_name>` on the Storage Target.
- `duration_seconds`: Optional non-negative number.
- Any `file_path` field is ignored; the manager always derives the path as `<project_id>/<job_id>/<file_name>`.
- **Server-side verification:** Before marking the job `success`, the manager verifies the artifact on the Storage Target:
  1. Confirms the file exists at `<project_id>/<job_id>/<file_name>`.
  2. Verifies the stored file size equals `bytes_uploaded`.
  3. For multipart S3 jobs, verifies the S3 `ETag` in O(1) via `HeadObject` without downloading the object; for single-PUT S3 and `local` jobs, verifies the SHA-256 digest matches `sha256`.
  - If the artifact is definitively missing, truncated, or corrupted, the job is marked `failed` with the verification error message (`200 OK` with `status: "failed"` and `failure_reason: "verification_failed"`).
  - If the Storage Target is temporarily unreachable or returns a transient/infrastructure error during verification, the manager keeps the job `in_progress`, refreshes its lease, and responds with `503 Service Unavailable`. Clients **should retry** `POST /api/backup-jobs/<job_id>/result` with backoff when receiving `503` or network errors.

#### Failure Payload

```http
POST <BACKUP_MONITOR_URL>/api/backup-jobs/<job_id>/result
Authorization: Bearer <BACKUP_KEY>
Content-Type: application/json

{
  "status": "failed",
  "error_message": "pg_dump exited with code 1",
  "duration_seconds": 3.1
}
```

- `error_message` is **required** (non-empty string) when `status` is `"failed"`. `bytes_uploaded`, `sha256`, and `file_name` are optional and stored as metadata if supplied.
- **Client abort / early failure:** Sending `{ "status": "failed", "error_message": "..." }` is valid on **both** `triggered` and `in_progress` jobs and immediately transitions the job to `failed`, releasing the Project lock. (Sending `{ "status": "success" }` on a `triggered` job is rejected with `409 Conflict`.)

#### Structured `failure_reason` Codes

Failed and rejected Backup Jobs include a machine-readable `failure_reason` field (`null` for active or successful jobs):

| Value | Meaning |
| :--- | :--- |
| `startup_timeout` | `triggered` job did not transition to `in_progress` within 30 seconds |
| `lease_expired` | `in_progress` job exceeded its lease or max runtime cap |
| `verification_failed` | Server-side artifact verification failed on `/result` |
| `client_reported` | Client reported `status: "failed"` to `POST /:id/result` |
| `trigger_rejected` | Outbound trigger webhook failed (HTTP error, network error, redirect, timeout) |
| `cancelled` | Cancelled by operator (`POST /:id/cancel`) or rejected on Project archive |

#### Idempotent Retries

Retrying `POST /api/backup-jobs/<job_id>/result` for an already-terminal job (`success`, `failed`, or `rejected`)—including concurrent retries racing through Backup File Verification—returns `200 OK` with the existing job record if `status`, `file_name`, `bytes_uploaded`, `sha256` (case-insensitive), and `error_message` match the persisted job. Conflicting payloads return `409 Conflict` without modifying the record.

---

## Retired Endpoints & Error Reference

### Retired Endpoints (`410 Gone`)

- `POST /api/backup-jobs/report` — Use `POST /api/backup-jobs/start` and `POST /api/backup-jobs/:id/result`.
- `GET /api/storage-targets/:id/credentials` — Use `POST /api/backup-jobs/:id/upload-url` (`s3`) or `PUT /api/backup-jobs/:id/upload` (`local`).

### Common Error Responses

> Error body shapes: `401`/`403` from `BACKUP_KEY` authentication return `{ "error": "<message>" }` (e.g. `Unauthorized`, `Project is archived`). Other errors return `{ "status": "error", "message": "<message>" }`, plus `job_id` on some `409` responses. Clients should rely on the HTTP status code rather than parsing the body.

| Status | Meaning |
| ------ | ------- |
| `400`  | Invalid request body/file name; upload endpoint mismatched with Storage Target type (e.g. `/upload-url` on `local`, `/upload` on `s3`); or, on `/start`, the Project is archived, no Storage Target is specified/configured, or the Storage Target is missing, inactive, or of a disabled type (e.g. `sftp`). |
| `401`  | Missing, invalid, or revoked `BACKUP_KEY`. |
| `403`  | Any request with a `BACKUP_KEY` of an archived Project, job belongs to another Project, or Storage Target is inactive (`/upload-url`, `/upload`, multipart). |
| `404`  | Backup Job not found. |
| `409`  | Active job already exists (`/start`), job lease expired or invalid state transition (`/heartbeat`, `/upload-url`, `/upload`), or conflicting `/result` retry. |
| `410`  | Retired endpoint called. |
| `429`  | Rate limit exceeded (pre-auth IP limit on repeated `401`/`403` attempts, or per-Project backup-client quota). Honor `Retry-After` / `RateLimit-Reset` headers and retry with exponential backoff. |
| `503`  | Storage Target temporarily unavailable during `/result` verification (job remains `in_progress` with refreshed lease; retry with backoff). |

---

## Schedules & Timezones

All cron schedules configured in MeeAtWork are evaluated in **UTC**.

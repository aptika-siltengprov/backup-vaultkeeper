# Mee-at-Work Backup Manager

A secure, self-hosted backup orchestration and monitoring system. It allows operators to configure central Storage Targets (S3, SFTP, and Local filesystems), register client Apps, trigger backups on-demand, and monitor backup event history.

## System Architecture & Security Model

The system utilizes a secure **Two-Step Credential Flow** and a **Dual-Secret Authentication Pattern** to ensure target credentials never travel over insecure channels.

```mermaid
sequenceDiagram
    autonumber
    actor Operator
    participant Dashboard as Monitor Dashboard
    participant Backend as Monitor Backend (SQLite)
    participant Client as Client App (Self-Hosted)
    participant Storage as Storage Target (S3/SFTP/Local)

    Operator->>Dashboard: Click "Trigger Backup"
    Dashboard->>Backend: POST /api/backup-jobs/trigger (Session Auth)
    Note over Backend: Create Job (status: triggered)<br/>Decrypt Trigger Token
    Backend->>Client: POST /api/backup/trigger (Auth: Bearer Trigger Token)
    Note over Client: Verify Trigger Token<br/>Acknowledge immediately (200 OK)
    Client-->>Backend: 200 OK (Avoids Webhook Timeout)
    
    rect rgb(200, 220, 245)
        Note over Client: Background Execution
        Client->>Backend: GET /api/storage-targets/:id/credentials?job_id=:job_id (Auth: Bearer App Key)
        Note over Backend: Validate App Key<br/>Verify job ownership<br/>Transition job status: in_progress
        Backend-->>Client: 200 OK (Unmasked Credentials)
        Client->>Client: Execute backup creation
        Client->>Storage: Upload backup archive
        Client->>Backend: POST /api/backup-jobs/:job_id/result (Auth: Bearer App Key)
        Note over Backend: Transition job status: success | failed
        Backend-->>Client: 200 OK
    end
```

### Key Security Designs

1. **Two-Step Credential Flow (ADR-0008)**: 
   Outbound triggers (webhook push) from the manager to client Apps carry a `job_id`, `callback_url`, and `storage_target_id`. They contain no target credentials. The `storage_target_id` tells the client which target's credentials to fetch. Client Apps then make an inbound, App Key-authenticated pull request to fetch credentials from the manager. This prevents secrets from being logged or exposed in the webhook push channel.
2. **Dual-Secret App Setup**:
   Each client App uses two distinct secrets:
   - **Trigger Token**: Encrypted at rest in the manager's SQLite DB using `BETTER_AUTH_SECRET`. Used by the manager to sign outbound triggers, and verified by the client App.
   - **App Key**: Stored as a bcrypt hash in the manager's DB. Generated once and shown once to the operator. Used by the client App to authenticate requests back to the manager (`GET /credentials` and `POST /result`).
3. **SSRF Guard (ADR-0009)**:
   The backend validates all outbound webhook App URLs against a blocklist of private network ranges (TOCTOU rebinding protected in production environments) to prevent Server-Side Request Forgery.
4. **Secret Masking**:
   Storage target configurations shown in the UI/operators API are masked (e.g. S3 access keys are truncated to `************ABCD`, SFTP passwords/keys are fully hidden). Unmasked secrets are only provided to client Apps requesting credentials for active backup jobs.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Node.js, Express 5, Better-SQLite3, Better Auth, Winston, Morgan, Helmet, Zod |
| **Frontend** | React 19, Vite 8, TanStack Router v1, TanStack Form, TanStack Table, Tailwind CSS v4, shadcn/ui |
| **Language** | TypeScript (Strict mode enabled in both apps) |
| **Modules** | ESM (`"type": "module"` in packages) |

---

## Getting Started (Local Development)

### 1. Prerequisites
Ensure you have **Node.js (18 or higher)** and `make` installed on your machine.

### 2. Dependency Installation
Install dependencies for both packages from the project root:
```bash
make install
```

### 3. Environment Configuration
Copy the template `.env.example` in the `backend/` directory to `.env`:
```bash
cp backend/.env.example backend/.env
```
Open `backend/.env` and configure the settings:
* `AUTH_MODE`: Choose `password` (single-owner) or `full` (multi-user).
* `BETTER_AUTH_SECRET`: A secure 32-character string.
* `BETTER_AUTH_URL`: The URL of the authentication server (defaults to `http://localhost:3000/api/auth/ba`).
* `AUTH_OWNER_PASSWORD`: Password for the default owner account in `password` auth mode.

### 4. Running the Dev Servers
Run both backend and frontend development servers in parallel:
```bash
make dev
```
* **Frontend Dashboard**: `http://localhost:5173`
* **Backend API**: `http://localhost:3000`

---

## Auth Modes & Administration

### Auth Mode: `password`
* Seeds a single owner account with email `owner@mail.local` automatically at server startup if `AUTH_OWNER_PASSWORD` is defined in `.env`.
* If registration is disabled/closed, this is the only account that can access the panel.

### Auth Mode: `full`
* Supports multiple user accounts.
* Public sign-ups are blocked by default via the **Closed Registration** policy (endpoints return `403 Forbidden` for security). 
* To create users or reset passwords, use the backend CLI scripts:

#### Creating a user:
Run from the `backend` directory:
```bash
npm run user:create -- --email <email> --password <password> --name "<name>" [--username <username>]
```

#### Resetting a user's password:
Run from the `backend` directory:
```bash
npm run user:reset-password -- --email <email> --new-password <new-password>
```

---

## Client-Side Integration Guide

To connect a self-hosted App to the monitoring system, the client App must implement an inbound trigger endpoint, fetch storage credentials, perform the backup, and report the results back to the manager.

### 1. Client Environment Variables
Configure the client App with the following credentials obtained from the manager's dashboard:
```ini
BACKUP_MANAGER_URL=http://localhost:3000
BACKUP_APP_KEY=mw_...              # Generated App Key (Shown once)
BACKUP_TRIGGER_TOKEN=tr_...        # Generated Trigger Token (Shown once)
```

### 2. Implement the Inbound Webhook: `POST /api/backup/trigger`
Your client App must expose a public HTTP POST endpoint at `/api/backup/trigger`.

#### Request Headers:
```http
Authorization: Bearer <BACKUP_TRIGGER_TOKEN>
Content-Type: application/json
```

#### Request Payload:
```json
{
  "job_id": "bk_8ea2f35...",
  "callback_url": "http://localhost:3000/api/backup-jobs/bk_8ea2f35.../result",
  "storage_target_id": 1
}
```

*Note: The `storage_target_id` tells your client which Storage Target's credentials to fetch in the next step. Use this value rather than a hardcoded or pre-configured target ID.*

#### Client Behavior:
1. **Validate Authorization**: Compare the `Bearer` token with your local `BACKUP_TRIGGER_TOKEN`. Reject with `401 Unauthorized` if it doesn't match.
2. **Respond Immediately**: Return `200 OK` (or `202 Accepted`) within **10 seconds** to acknowledge receipt. The monitoring system uses a timeout; if you do not respond quickly, the job will be marked as `rejected`.
3. **Launch Background Process**: Asynchronously kick off the backup worker, passing `job_id` and `callback_url` to it.

---

### 3. Fetch Storage Target Credentials (Background Worker)
The background worker must request credentials from the manager. Use the `storage_target_id` received in the trigger payload to determine which target's credentials to fetch.

#### Request:
```http
GET <BACKUP_MANAGER_URL>/api/storage-targets/<storage_target_id>/credentials?job_id=<job_id>
Authorization: Bearer <BACKUP_APP_KEY>
```
*Note: Passing the `job_id` query parameter transitions the job status from `triggered` to `in_progress` in the manager database and sets `started_at` to the current time.*

#### Response Payload (Type: Local):
```json
{
  "type": "local",
  "local_path": "/var/data/backups"
}
```

#### Response Payload (Type: S3):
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

#### Response Payload (Type: SFTP):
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

### 4. Upload and Report Result
1. Perform the backup archive creation (e.g. database dump, tarball compression).
2. Upload the file to the target destination using the credentials retrieved in Step 3.
3. Make a POST request to the `callback_url` received in the trigger webhook to report the final result.

#### Request Headers:
```http
Authorization: Bearer <BACKUP_APP_KEY>
Content-Type: application/json
```

#### Report Success Payload:
```json
{
  "status": "success",
  "bytes_uploaded": 52428800,   // Optional: Size in bytes
  "duration_seconds": 32,       // Optional: Time taken in seconds
  "file_name": "prod-db-2026-06-23.sql.gz",  // Optional: Backup filename
  "file_path": "app-1/bk_xxx/prod-db-2026-06-23.sql.gz"  // Optional: Storage-relative path
}
```

#### Report Failure Payload:
```json
{
  "status": "failed",
  "error_message": "S3 Upload failed: Connection reset by peer" // Required if failed
}
```

---

### 5. Alternative: Self-Reported Backups (e.g. internal cron)
If your App runs its own backups (e.g., via local cron jobs) and you want them recorded on the manager dashboard, report them directly:

#### Request:
```http
POST <BACKUP_MANAGER_URL>/api/backup-jobs/report
Authorization: Bearer <BACKUP_APP_KEY>
Content-Type: application/json
```

#### Payload:
```json
{
  "storage_target_id": 1,
  "status": "success",          // Or "failed"
  "bytes_uploaded": 4512000,    // Optional
  "duration_seconds": 15,       // Optional
  "error_message": null,        // Required if status is failed
  "file_name": "nightly-dump.sql.gz",  // Optional: Backup filename
  "file_path": "cron/app-1/nightly-dump.sql.gz"  // Optional: Storage-relative path
}
```

---

## Makefile Commands

All main operations are exposed through the root Makefile:

| Command | Action |
|---|---|
| `make dev` | Starts frontend and backend dev servers |
| `make dev-backend` | Starts backend dev server (nodemon + tsx) |
| `make dev-frontend` | Starts frontend dev server (Vite) |
| `make build` | Compiles backend TS and builds Vite production bundle |
| `make typecheck` | Runs typechecks on both backend and frontend code bases |
| `make test` | Runs all backend and frontend unit tests in Vitest |
| `make lint` | Runs ESLint analysis |
| `make lint-fix` | Runs ESLint and applies automatic syntax fixes |
| `make format` | Runs Prettier format formatter across all folders |
| `make install` | Runs `npm install` across backend and frontend |

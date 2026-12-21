# MeeAtWork

A self-hosted personal multitool and operations manager designed for everyday jobs, task and project tracking, developer workflows, and backup orchestration. MeeAtWork unifies your daily work focus, project management, and infrastructure monitoring into a single developer dashboard.

## Capabilities

- **Personal Task & Project Management**: Organize projects, task boards (Kanban & table views), task sequences, milestones, labels, and focus queues (`My Focus`).
- **Backup Orchestration & Monitoring**: Centralized storage targets (S3, SFTP, and Local filesystems), client app registry, on-demand or scheduled cron triggers, automated backup file integrity verification, and audit logs.
- **Unified Security & Identity**: Session authentication via Better Auth (`password` or `full` mode), token encryption at rest, SSRF guards, and masked credentials.

## Backup Orchestration Architecture & Security Model

The system utilizes a secure **Two-Step Credential Flow** and a **Dual-Secret Authentication Pattern** to ensure target credentials never travel over insecure channels.

```mermaid
sequenceDiagram
    autonumber
    actor Operator
    participant Scheduler as Cron Scheduler
    participant Dashboard as Monitor Dashboard
    participant Backend as Monitor Backend (SQLite)
    participant Client as Client App (Self-Hosted)
    participant Storage as Storage Target (S3/SFTP/Local)

    alt Manual Trigger
        Operator->>Dashboard: Click "Trigger Backup"
        Dashboard->>Backend: POST /api/backup-jobs/trigger (Session Auth)
    else Scheduled Trigger
        Scheduler->>Backend: Auto-trigger (Cron)
    end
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
   Outbound triggers (webhook push) from the manager to client Apps carry a `job_id` and `storage_target_id` (no `callback_url` or target credentials). Client Apps construct all manager API URLs from `BACKUP_MONITOR_URL` and make an inbound, Backup Key-authenticated pull request to fetch job-bound credentials from the manager. This prevents secrets from being logged or exposed in the webhook push channel.
2. **Dual-Secret App Setup**:
   Each client App uses two distinct secrets:
   - **Trigger Token**: Encrypted at rest in the manager's SQLite DB using `BETTER_AUTH_SECRET`. Used by the manager to sign outbound triggers, and verified by the client App.
   - **Backup Key** (App Key): Stored as a SHA-256 hash in the manager's DB. Generated once and shown once to the operator. Used by the client App to authenticate requests back to the manager (`/start`, `/upload-grant`, `/upload`, `/multipart/*`, `/heartbeat`, `/result`).
3. **SSRF Guard (ADR-0009)**:
   The backend validates all outbound webhook App URLs against a blocklist of private/CGNAT (`100.64.0.0/10`) and unspecified (`::`) network ranges in production environments to prevent Server-Side Request Forgery (DNS rebinding/TOCTOU is an accepted risk per ADR-0009; set `SSRF_GUARD_ENABLED=false` for Tailscale or private-LAN setups).
4. **Secret Masking**:
   Storage target configurations shown in the UI/operators API are masked (e.g. S3 access keys are truncated to `************ABCD`). Unmasked S3/SFTP credentials are no longer served via `/credentials` (retired `410 Gone` per ADR-0018/ADR-0019); client Apps receive short-lived Upload Grants instead.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Node.js, Express 5, Better-SQLite3, Better Auth, Winston, Morgan, Helmet, Zod, node-cron |
| **Frontend** | React 19, Vite 8, TanStack Router v1, TanStack Form, TanStack Table, Tailwind CSS v4, shadcn/ui |
| **Language** | TypeScript (Strict mode enabled in both apps) |
| **Modules** | ESM (`"type": "module"` in packages) |

---

## Getting Started (Local Development)

### 1. Prerequisites
Use **Node.js 24** to match the backend Docker image, along with `make` and the pnpm version specified in `package.json`. With nvm, run `nvm install` from the project root to select the version in `.nvmrc`.

### 2. Dependency Installation
Install dependencies for both packages from the project root:
```bash
make install
```

If you switch Node.js versions and see a `NODE_MODULE_VERSION` mismatch, run `pnpm rebuild better-sqlite3` from the project root to rebuild the SQLite binding for the active runtime.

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

Run the backend, frontend, and scheduler development servers in parallel:
```bash
make dev
```
* **Frontend Dashboard**: `http://localhost:5173`
* **Backend API**: `http://localhost:3000`
* **Scheduler**: Runs in the background

---

## Running with Docker Compose (Production)

MeeAtWork is designed to run in production out-of-the-box using Docker Compose. All services are routed through a single Nginx gateway.

### 1. Production Settings
Copy the root environment template to `.env.production`:
```bash
cp .env.example .env.production
```
Open `.env.production` and configure your settings. The default production domain is configured as `mee-at-work.null`:
* `CORS_ORIGIN=http://mee-at-work.null`
* `BETTER_AUTH_URL=http://mee-at-work.null/api/auth/ba`
* `HOST_PORT=80` (or `443` if SSL-terminated externally)
* `BETTER_AUTH_SECRET`: A secure 32-character string (generate with `openssl rand -base64 32`).
* `AUTH_MODE`: `password` (single owner) or `full` (multi-user).
* `AUTH_OWNER_PASSWORD`: Password for the default owner account in `password` auth mode.
* `RUSTFS_ACCESS_KEY` & `RUSTFS_SECRET_KEY`: Credentials for the S3-compatible storage engine.
* `SFTP_USER` & `SFTP_PASSWORD`: Credentials for the SFTP storage engine.

### 2. DNS Resolution for Staging/Testing
To test the containerized system locally using the production domain `mee-at-work.null` (to resolve connection testing and pre-signed URL loopbacks):
1. Add `mee-at-work.null` to your host machine's `/etc/hosts` file:
   ```text
   127.0.0.1 mee-at-work.null
   ```
2. Inside `compose.yaml`, a network alias is defined for the `gateway` container to respond to `mee-at-work.null`. This ensures that when the `backend` container calls the storage services using the public domain, the internal Docker DNS routes the requests directly through the gateway.

### 3. Deploying the Stack
Run the stack using Docker Compose:
```bash
docker compose -f compose.yaml --env-file .env.production up -d --build
```
This will launch:
* **Gateway (Nginx)**: Proxying port 80 to backend/frontend services.
* **Backend API**: Running the Node/Express app.
* **Scheduler**: Running the backup trigger schedules and file verification schedules.
* **Frontend Dashboard**: Served statically via Nginx on `http://mee-at-work.null`.
* **RustFS**: S3-compatible storage engine (configured with the bucket `backups`).
* **SFTP**: Optional staging SFTP container (SFTP storage targets are disabled in the app per ADR-0016).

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

See [`CLIENT.md`](./CLIENT.md) for a standalone guide to integrate your App with the backup manager. A fully compliant Client App needs to handle:

1. **Inbound Webhooks**: Acknowledging `/api/backup/trigger` requests.
2. **Credential Fetching**: Retrieving temporary storage credentials via App Key.
3. **Execution & Upload**: Creating the backup artifact and uploading it directly to the designated Storage Target.
4. **Result Reporting**: Posting success or failure back to the manager.
5. **Self-Reporting (Optional)**: If the client runs its own cron, pushing backup results directly without waiting for a trigger.

*(Note: Downloading backup files is done by the operator via the Manager UI, not the client App).*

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
| `make install` | Runs `pnpm install` across the workspace |

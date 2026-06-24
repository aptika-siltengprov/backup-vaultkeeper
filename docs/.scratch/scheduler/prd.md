# PRD: Scheduled/Recurring Backup Triggers and Scheduled Backup File Verification

Status: ready-for-agent

## Problem Statement

Operators of monitored Apps want backups and integrity verification to happen automatically without manual intervention. Currently, Backup Jobs can only be triggered manually by an operator from the web UI or self-reported by the App. Additionally, Backup File Verifications (file health checks) must be manually initiated by the operator. Operators need to define automated recurring schedules for both running backups and verifying that the resulting files still exist and are valid on their Storage Targets.

## Solution

We will introduce a background scheduler process that reads App-level cron configurations for backups and file verifications. The scheduler runs a stateless loop once every minute to evaluate and execute scheduled tasks. Operators configure these schedules in the App settings form using standard cron syntax with the aid of common presets. Scheduled triggers are logged as `'scheduled'` backup jobs, and scheduled verifications are recorded in the history log using a limit-bounded fallback loop to ensure the integrity of the latest files.

## User Stories

1. As an operator, I want to configure a Backup Schedule for a monitored App, so that backups can run automatically at set times without my manual intervention.
2. As an operator, I want to configure a Verification Schedule for a monitored App, so that the system automatically checks the integrity of uploaded backup files on a regular basis.
3. As an operator, I want to use standard cron expressions (e.g., `0 2 * * *`) for both schedules, so that I have fine-grained control over when these events occur.
4. As an operator, I want helper buttons in the App settings form to quickly autofill common cron schedules (e.g., Hourly, Daily, Weekly), so that I don't have to remember cron syntax for basic use cases.
5. As an operator, I want to leave the Backup Schedule or Verification Schedule empty (null), so that I can disable automatic triggers and verifications for specific Apps.
6. As an operator, I want the scheduler to run as a separate background process, so that heavy scheduled workloads do not interfere with the responsiveness of the main web application or API server.
7. As an operator, I want scheduled backup triggers to respect the concurrency guard, so that the system does not trigger a new backup if the App is already running an active Backup Job.
8. As an operator, I want to see a record in the backup history when a scheduled trigger is skipped due to a concurrency conflict, so that I can easily diagnose why a backup did not execute.
9. As an operator, I want the scheduled Backup File Verification to automatically target the latest successful Backup Job for that App, so that the most recent restore point is validated.
10. As an operator, I want the scheduled Backup File Verification to check preceding successful Backup Jobs (up to a limit of $N=3$) if the latest one fails, so that I can know if at least one recent backup remains valid.
11. As an operator, I want scheduled backup jobs to appear in the App detail backup table with a distinct "Scheduled" badge, so that I can easily differentiate automated backups from manual triggers or self-reported events.
12. As an operator, I want scheduled verification results to appear in the verification history with a `"via system"` note, so that I can distinguish them from my manual checks.
13. As an operator, I want invalid cron expressions to be rejected during App creation or editing, so that I am prevented from setting broken schedules.
14. As an operator, I want to be able to run and test the scheduler process in my development environment alongside the backend and frontend dev servers using a single command.

## Implementation Decisions

### 1. Database Schema Changes

We will add two new columns to the `apps` table:
* `backup_schedule`: `TEXT` (nullable), stores the cron expression for backups.
* `verification_schedule`: `TEXT` (nullable), stores the cron expression for Backup File Verification.

The `backup_jobs` table's `triggered_by` column constraint will be updated to accept the value `'scheduled'`. In the development environment, the database initialization service will reset the `backup_jobs` table (drop and recreate) to update the check constraint.

### 2. Stateless Background Scheduler Process

A new standalone Node.js process (`src/scheduler.ts`) will run concurrently with the backend API.
* It uses a stateless tick loop that wakes up every 60 seconds (using a standard timer).
* In each tick, it queries the database for all active Apps with non-null schedules.
* For each App, it parses and evaluates the cron expression against the current minute using the `node-cron` package.
* If a Backup Schedule matches:
  * It triggers a backup job. If the App has an active Backup Job (status `triggered` or `in_progress`), it creates a new Backup Job record with status `rejected` and `error_message = 'Scheduled backup skipped: another backup job is already in progress'`.
* If a Verification Schedule matches:
  * It looks up the latest successful Backup Job for the App.
  * It initiates a Backup File Verification (`verified_by = 'system'`).
  * If the verification fails (status `'failed'`), it loops back to verify the next preceding successful Backup Job, repeating this fallback verification check up to a limit of $N=3$ successful jobs.

### 3. API Contracts

* `POST /api/apps` and `PUT /api/apps/:id`:
  * Payload accepts `backupSchedule` (string | null) and `verificationSchedule` (string | null).
  * Validates that the strings are valid cron expressions using `node-cron.validate(expression)` before persisting.

* `GET /api/apps/:id`:
  * Returns `backupSchedule` and `verificationSchedule` in the payload.

### 4. Frontend UI Components

* **App Form (`app-modal.tsx`)**:
  * Add two text input fields: "Backup Schedule (Cron)" and "Verification Schedule (Cron)".
  * Below each input, render quick autofill buttons for:
    * "Hourly" (`0 * * * *`)
    * "Daily at 2 AM" (`0 2 * * *`)
    * "Weekly on Sunday" (`0 2 * * 0`)
  * Displays validation errors inline if the backend returns an invalid cron format.

* **Backup History & Detail (`backup-columns.tsx`, `backup-detail-dialog.tsx`)**:
  * Map `triggered_by === 'scheduled'` to an `<Badge variant="info">Scheduled</Badge>` badge.

## Testing Decisions

### 1. Good Test Principles
Tests must assert observable behaviors rather than internal implementation details:
* Route tests verify HTTP request/response payloads, status codes, and database side effects.
* Service tests verify state transitions, output values, and database logs.
* Scheduler tests verify that the correct triggers are called for matching times and ignored for non-matching times.

### 2. Tested Modules
* **`apps-service`**: Verify CRUD operations for schedule fields.
* **`backup-jobs-service`**: Verify trigger logic with `triggered_by = 'scheduled'` and concurrency handling (creation of `'rejected'` job).
* **`backup-verification-service`**: Verify the scheduled verification fallback loop (checks up to 3 preceding successful jobs if the latest fails).
* **`apps-routes`**: Verify cron validation during App creation/updates.
* **`scheduler`**: Verify the 60-second stateless tick matching logic using time-mocking.
* **Frontend Form & Badges**: Verify inputs, presets, and rendering of the `"Scheduled"` badge.

### 3. Prior Art
* Database migrations: `db-init-service.ts` (apps table migration logic).
* Outbound webhook triggering: `backup-jobs-service.test.ts` and `trigger-sender.test.ts`.
* File verification: `backup-verification-service.test.ts`.
* Route testing: `apps-routes.test.ts`.
* Frontend Dialogs: `app-modal.tsx`.

## Out of Scope

* **Visual Cron Editor**: A complex drag-and-drop schedule builder is out of scope. Text inputs with helper presets are sufficient.
* **Custom Timeout Configuration**: Configuring custom job timeout intervals per App is deferred. The system will continue to use the global timeout limit.
* **Notification Dispatching**: Immediate push notification/alert dispatching (email, webhook) when scheduled tasks fail is out of scope. Results are logged in the dashboard.
* **Active Job Termination**: Automatically terminating an active job if a new scheduled trigger fires is not supported.

## Further Notes

* In development, `make dev` will launch the server, frontend, and scheduler in parallel. Running the scheduler separately requires adding the `dev-scheduler` target to the root `Makefile` and `dev:scheduler` script to the backend's `package.json`.
* SQLite connection is configured with Write-Ahead Logging (WAL) or handled sequentially to avoid database locking issues when both the API server and scheduler processes write to the database concurrently.

# Issue 02: Concurrency Guard & Badge Mapping for Scheduled Backups

Status: ready-for-agent

## Parent

- [prd.md](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/prd.md)

## What to build

Update the Backup Job schema, constraints, concurrency trigger handling, and frontend status display to support `'scheduled'` triggers.

First, update the `backup_jobs` table's `triggered_by` CHECK constraint to allow `'scheduled'` (recreating/resetting the table in the database init service). Implement the trigger execution logic where:
- If a scheduled trigger is fired but the App already has an active Backup Job, the system creates a Backup Job record with status `rejected`, `triggered_by = 'scheduled'`, and `error_message = 'Scheduled backup skipped: another backup job is already in progress'`.
Second, update the frontend backup history columns and detail dialog to map `triggered_by = 'scheduled'` to a distinct `"Scheduled"` badge.

## Acceptance criteria

- [ ] The `backup_jobs` table's `triggered_by` column allows the value `'scheduled'`.
- [ ] Database init service drops and recreates the `backup_jobs` table in the development phase to apply this new CHECK constraint.
- [ ] Triggering a scheduled backup when the App has an active job (status `triggered` or `in_progress`) inserts a `backup_jobs` record with status `rejected`, `triggered_by = 'scheduled'`, and the concurrency error message.
- [ ] The frontend backup list table renders a distinct, styled `"Scheduled"` badge when `triggeredBy` is `'scheduled'`.
- [ ] The backup detail dialog displays the `"Scheduled"` badge.
- [ ] Tests verify the updated CHECK constraint, concurrency guard behavior, and badge mapping on the UI.

## Blocked by

- [Issue 01: Backup Schedule Configuration & Validation (CRUD)](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/01-backup-schedule-crud.md)

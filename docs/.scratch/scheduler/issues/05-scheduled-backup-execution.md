# Issue 05: Scheduled Backup Trigger Execution

Status: ready-for-agent

## Parent

- [prd.md](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/prd.md)

## What to build

Connect the stateless scheduler tick loop to the backup trigger logic.

During each 60-second tick, the scheduler queries the database for all active (non-deleted) Apps that have a non-null `backup_schedule`. For each App, it parses the cron expression and checks if it matches the current minute. If it matches, it triggers a backup job. The trigger is authenticated with the App's Trigger Token, sent with `triggered_by = 'scheduled'`, and handles concurrency guards using the `'rejected'` job record creation logic implemented in Issue 02.

## Acceptance criteria

- [ ] The scheduler process tick queries all active, non-deleted Apps with configured `backup_schedule` strings.
- [ ] Uses a cron parsing utility (e.g. evaluating the expression against the current time) to check if the schedule matches the current minute.
- [ ] If a match occurs, it invokes the backup trigger logic to create a new job in `triggered` status, decrypts the Trigger Token, and makes the outbound HTTP webhook request to the App.
- [ ] Triggers use `'scheduled'` for `triggered_by`.
- [ ] If the App already has an active job, it creates a `'rejected'` job record (as per Issue 02 logic).
- [ ] Integration tests mock the database query to return active Apps with schedules, mock the current system time, run a single scheduler tick, and assert that the correct triggers are executed (and non-matching ones are ignored).

## Blocked by

- [Issue 01: Backup Schedule Configuration & Validation (CRUD)](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/01-backup-schedule-crud.md)
- [Issue 02: Concurrency Guard & Badge Mapping for Scheduled Backups](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/02-concurrency-badge.md)
- [Issue 04: Standalone Scheduler Process & Dev Workflow](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/04-scheduler-process-workflow.md)

# Issue 03: Verification Schedule Configuration & Validation (CRUD)

Status: ready-for-agent

## Parent

- [prd.md](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/prd.md)

## What to build

Implement the configuration and validation (CRUD) of the Verification Schedule for monitored Apps.

We will add a `verification_schedule` column (TEXT, nullable) to the `apps` table. During App creation and updates, the API will validate the cron string. The App form in the UI will allow editing this field with presets (Hourly, Daily, Weekly) that auto-populate the field, matching the pattern established in Issue 01.

## Acceptance criteria

- [ ] The `apps` table has a `verification_schedule` column (TEXT, nullable).
- [ ] Backend Zod validation checks that `verificationSchedule` is either `null`, empty, or a valid cron expression (using `node-cron.validate`).
- [ ] Creating or updating an App via the API returns a 400 error if `verificationSchedule` is invalid.
- [ ] The App settings modal includes a "Verification Schedule (Cron)" text field.
- [ ] Quick preset links (Hourly, Daily at 2 AM, Weekly on Sunday) are rendered below the input field and auto-populate it on click.
- [ ] The `verification_schedule` is correctly persisted and retrieved via the App API.
- [ ] Integration tests verify the schema, validation, API routes, and form rendering.

## Blocked by

- [Issue 01: Backup Schedule Configuration & Validation (CRUD)](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/01-backup-schedule-crud.md)

# Issue 01: Backup Schedule Configuration & Validation (CRUD)

Status: ready-for-agent

## Parent

- [prd.md](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/prd.md)

## What to build

Implement the configuration and validation (CRUD) of the Backup Schedule for monitored Apps. This is a complete vertical slice spanning database, API routes, frontend forms, and tests.

We will add a `backup_schedule` column to the `apps` table. During App creation and updates, the API will accept and validate the cron string. The App form in the UI will allow editing this field with the help of quick-presets (Hourly, Daily, Weekly) that auto-populate the field.

## Acceptance criteria

- [ ] The `apps` table has a `backup_schedule` column (TEXT, nullable).
- [ ] Backend Zod validation checks that `backupSchedule` is either `null`, empty, or a valid cron expression (using `node-cron.validate`).
- [ ] Creating or updating an App via the API returns a 400 error if `backupSchedule` is an invalid cron string, and 200/201 on success.
- [ ] The App settings/creation modal includes a "Backup Schedule (Cron)" text field.
- [ ] Common preset buttons/links (Hourly, Daily at 2 AM, Weekly on Sunday) are rendered below the input field and auto-populate it on click.
- [ ] Saving the App form correctly persists the `backup_schedule` value to the database, and it is displayed when editing again.
- [ ] Integration tests verify the schema, Zod validation, API routes, and form rendering.

## Blocked by

None - can start immediately

# Issue 06: Scheduled Backup File Verification and Fallback Loop

Status: ready-for-agent

## Parent

- [prd.md](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/prd.md)

## What to build

Connect the stateless scheduler tick loop to the Backup File Verification logic and implement the fallback validation loop.

During each 60-second tick, the scheduler queries all active, non-deleted Apps that have a non-null `verification_schedule`. For each App, if the schedule matches the current minute:
- The system finds the latest successful Backup Job for that App.
- It runs the Backup File Verification for this job (`verified_by = 'system'`), which checks that the file exists and matches size on S3/local/SFTP targets.
- If the verification fails, the system automatically loops back and verifies the next preceding successful Backup Job, up to a limit of $N=3$ successful jobs, ensuring we locate the most recent valid restore point.

## Acceptance criteria

- [ ] The scheduler process tick queries all active, non-deleted Apps with configured `verification_schedule` strings.
- [ ] If the cron expression matches the current minute, it queries the database for the latest successful Backup Job of the App.
- [ ] Initiates the Backup File Verification check for that job with `verifiedBy = 'system'`.
- [ ] If the verification fails (returns status `'failed'`), it automatically retrieves and runs verification on the next most recent successful job, repeating this up to a maximum limit of $N=3$ successful jobs.
- [ ] Logs warnings if no successful backup job exists, or if all checks in the fallback loop fail.
- [ ] Integration tests verify the scheduled verification check, the system attribution (`verified_by = 'system'`), and the fallback loop behavior when verifications fail.

## Blocked by

- [Issue 03: Verification Schedule Configuration & Validation (CRUD)](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/03-verification-schedule-crud.md)
- [Issue 04: Standalone Scheduler Process & Dev Workflow](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/issues/04-scheduler-process-workflow.md)

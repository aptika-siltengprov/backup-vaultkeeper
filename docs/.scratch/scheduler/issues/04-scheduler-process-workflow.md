# Issue 04: Standalone Scheduler Process & Dev Workflow

Status: ready-for-agent

## Parent

- [prd.md](file:///home/meeatwork/Workspace/personal/mee-at-work-backup/docs/.scratch/scheduler/prd.md)

## What to build

Implement the standalone scheduler process entry point and integrate it into the project's development workflow.

We will create a new Node.js entry point `src/scheduler.ts` in the backend project that boots up and runs a stateless loop once every 60 seconds (using a standard timer). We will define a new package.json script and a Makefile target `dev-scheduler` to run this process. We will update the root `make dev` command to start the scheduler in parallel alongside the backend and frontend dev servers.

## Acceptance criteria

- [ ] A standalone script `src/scheduler.ts` is created in the backend package.
- [ ] The script runs a continuous loop that executes a "tick" function once every 60 seconds (aligned with the start of the minute).
- [ ] A `dev:scheduler` script is added to `backend/package.json` that runs the scheduler via `tsx`.
- [ ] A `dev-scheduler` target is added to the root `Makefile` that triggers the script.
- [ ] The root `Makefile`'s `make dev` target is updated to run the scheduler in parallel (using standard backgrounding/parallel execution patterns).
- [ ] Running the scheduler outputs startup logs and tick execution logs using the application logger.
- [ ] Unit tests verify the scheduler process initialization, loop execution, and graceful shutdown on SIGTERM/SIGINT.

## Blocked by

None - can start immediately

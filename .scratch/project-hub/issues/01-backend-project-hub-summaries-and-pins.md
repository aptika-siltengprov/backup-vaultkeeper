# 01: Backend — `project-hub` Module, Project Summaries, and Pins

**Status:** ready-for-agent

**What to build:** New `apps/backend/src/modules/project-hub/` (index, routes, store, schemas) exposing curated Project Summaries and per-User Pinned Projects. Each of `tasks`, `backup`, `uptime` exports a per-Project summary function from its public barrel.

**Blocked by:** none

- [ ] `project_pins` table created via append-only migration in `db-init-service.ts` (`user_id`, `project_id` FK `ON DELETE CASCADE`, `position`, `created_at`, unique on user+project).
- [ ] `GET /api/project-hub/summaries` returns, per active Project: identity + `pinned`, Tasks (active, overdue, in-progress, next open Milestone), Backup (`configured`, last Backup Job status/time, next schedule run, Default Storage Target name), Uptime (`configured`, aggregate health from Critical Monitors, monitors up/total, open Incidents). Single request, no N+1.
- [ ] `PUT/DELETE /api/project-hub/pins/:projectId` pin and unpin for the current User; archived Projects are omitted from the pinned list but their pins persist and return on unarchive.
- [ ] Hub imports other modules via barrels only; no module imports the hub (verified by lint/import check).
- [ ] Supertest coverage: summaries shape, unconfigured Backup/Uptime, per-User pin isolation, archive/restore, Permanent Delete cascade.

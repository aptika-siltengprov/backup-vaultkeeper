# 04: Legacy Redirects and Cleanup

**Status:** ready-for-agent

**What to build:** Redirect old per-domain project routes to the Project Hub and delete the replaced pages and components.

**Blocked by:** 02, 03

- [ ] `/backups/projects`, `/uptime/projects` -> `/projects`; `/backups/projects/:id` -> `/projects/:id?tab=backups`; `/uptime/projects/:id` -> `?tab=uptime` (route tests).
- [ ] Removed: `routes/_auth/backups/projects/*`, `routes/_auth/uptime/projects/*` pages, `BackupProjectsPage`, `UptimeProjectsPage`, and the superseded backup/uptime/tasks detail wrappers and headers (only after reuse in 03 is confirmed).
- [ ] All in-app links to old routes updated; no dead exports or unused code (`make check` clean).
- [ ] AGENTS.md/README architecture notes updated; ADR-0015 status confirmed; `make test` passes.

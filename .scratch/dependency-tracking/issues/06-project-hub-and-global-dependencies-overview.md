# 06: Project Hub summary strip and Global Dependencies overview

**What to build:** Surface Dependency Tracking health across the entire workspace by adding a Dependencies summary strip to every Project Card and All Projects table row in Project Hub, and adding a global Dependencies overview page in the sidebar for triaging all active Dependency Targets across active Projects.

**Blocked by:** 01: Local Node Dependency Target, manual scan, and Project Dependencies tab; 03: Reusable Git Credentials with encryption and Secret Masking

**Status:** ready-for-agent

- [ ] Project Hub summaries include aggregated Dependencies metrics per Project (configured flag, target count, outdated counts, vulnerability counts by severity, and last scan status/timestamp), composed through the Dependency Tracking module's public barrel.
- [ ] Every Project Card and All Projects table row displays a Dependencies summary strip showing vulnerability and outdated counts—or "Not configured" when the Project has no Dependency Targets—matching Tasks, Backup, and Uptime.
- [ ] A global Dependencies overview page is accessible from the main sidebar navigation, listing all active Dependency Targets across all active (non-archived) Projects with aggregate vulnerability and outdated counters, quick navigation to each Project's Dependencies tab, and direct access to Git Credentials management.
- [ ] Operators can filter the global Dependencies overview by ecosystem (`go`, `php`, `node`), Project, vulnerability presence/severity, and search query, and trigger a manual scan directly from a target row.
- [ ] Archived Projects are excluded from the global Dependencies overview and restore cleanly if unarchived.
- [ ] Backend Project Hub summary and global overview API tests and frontend UI tests for Project Card, All Projects table, and the global Dependencies page pass.

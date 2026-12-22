# 07: Unify Scan API Contracts, Project Hub Aggregation, Window Queries, and UX Polish

**What to build:** Standardize scan summary API contracts across all Dependency Tracking endpoints, eliminate N+1 and double full-history queries, surface failing targets accurately in **Project Hub**, and polish remaining frontend state, navigation, and labeling inconsistencies.

**Blocked by:** 05: Prevent OOM Crashes and Move Manual Scans to Async 202 With Polling, 06: Harden Scan Lifecycle, Pruning, Graceful Shutdown, and Scheduled Retry Backoff

**Status:** ready-for-agent

- [ ] Target, overview, and snapshot endpoints consistently return `latest_scan` (latest scan of any status) and `latest_success_scan` (last successful scan), powered by SQLite `ROW_NUMBER() OVER (PARTITION BY target_id ORDER BY id DESC)` window queries instead of N+1 or double full-history scans.
- [ ] **Project Hub** summaries (`Project Card`, `All Projects` table, and Project Overview) aggregate `last_scan_status` across a Project's targets using `failed > running > success > null` precedence so failing targets are never masked by passing targets.
- [ ] The Project Overview tab renders a 4th **Dependencies** summary tile alongside Tasks, Backups, and Uptime.
- [ ] Global **Dependencies** search debounces requests by 250ms, hooks pass `AbortController.signal` to cancel superseded fetches, React Strict Mode double-fetches are avoided, editing the selected target refreshes its snapshot and invalidates router data, and clicking a target in the global table deep-links to `?tab=dependencies&targetId=<id>`.
- [ ] Vulnerability runtime/dev scope badges key on `${name}@${version}` instead of package name alone, the Git ref field label reads `"Branch or tag (optional)"`, and route imports use the `dependencies` feature's public barrel exclusively.
- [ ] Backend route/summary tests and frontend UI tests verify the unified API contract, constant-query window lookups, worst-status **Project Hub** aggregation, Project Overview tile, debounced search, target-edit snapshot refresh, deep-linking, and `name@version` scope classification.

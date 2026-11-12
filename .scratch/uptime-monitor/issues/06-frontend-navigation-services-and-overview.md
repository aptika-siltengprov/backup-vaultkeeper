# 06: Frontend — Uptime Sidebar Navigation, API Client Services & Overview Dashboard

**What to build:** Add the **Uptime** navigation section to the frontend layout, implement typed API client services for Uptime endpoints, and build the `/uptime` **Overview** control center displaying fleet health, active incidents, SSL warnings, latency trends, and **Self-Monitoring** status.

**Blocked by:** 05: Backend — Incidents API, Rollup Metrics, Retention Pruning & Overview API

**Status:** ready-for-agent

- [ ] The authenticated sidebar navigation includes an **Uptime** group linking to **Overview** (`/uptime`), **Projects** (`/uptime/projects`), **Monitors** (`/uptime/monitors`), and **Incidents** (`/uptime/incidents`) using `@remixicon/react` icons and breadcrumb metadata.
- [ ] Frontend API client functions (`src/services/uptime-*.ts`) and snake_case-to-camelCase mappers (`src/types/uptime.ts`) follow repo conventions (queries throw on `!res.ok` for `<Await>`; mutations return discriminated `{ success, data | error, fieldErrors }` unions) and have colocated unit tests.
- [ ] The `/uptime` **Overview** page renders KPI cards for total monitors, counts by **Monitor State** (`UP`, `DEGRADED`, `DOWN`, `UNKNOWN`, `PAUSED`), and overall fleet uptime percentage.
- [ ] The **Overview** page renders a **Self-Monitoring** status strip showing Scheduler health, Worker health, queue depth, queue delay, and last check execution age.
- [ ] The **Overview** page displays **Project** health summary cards, active **Incident**s, recent recoveries, SSL certificate expiration warnings, and response-time trend visuals, verified with Testing Library route tests.

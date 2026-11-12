# 01: Backend — Uptime Schema, Projects & Services CRUD API

**What to build:** Initialize the independent Uptime Monitoring database schema and provide authenticated REST endpoints to create, list, inspect, update, and delete **Project**s and **Service**s, including aggregate health state rollups computed strictly from **Critical Monitor**s.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] All Uptime Monitoring SQLite tables (`uptime_projects`, `uptime_services`, `uptime_monitors`, `uptime_tags`, `uptime_monitor_tags`, `uptime_check_queue`, `uptime_check_results`, `uptime_hourly_metrics`, `uptime_incidents`, `uptime_incident_events`, `uptime_system_heartbeats`) are created idempotently during database initialization with zero foreign keys to Backup Management tables.
- [ ] Authenticated operators can create, list, fetch by ID, update, and delete **Project**s via `/api/uptime/projects` (`GET`, `POST`, `GET /:projectId`, `PUT /:projectId`, `DELETE /:projectId`) with unique slug validation and cascading cleanup of child records.
- [ ] Authenticated operators can create, update, and delete **Service**s within a **Project** via `/api/uptime/projects/:projectId/services` (`POST`) and `/api/uptime/services/:serviceId` (`PUT`, `DELETE`).
- [ ] Fetching **Project**s and **Service**s returns each entity's aggregate health state derived strictly from its child **Critical Monitor**s (`critical = 1`) using worst-state precedence (`DOWN` > `UNKNOWN` > `DEGRADED` > `UP`), ignoring non-critical monitors and `PAUSED` monitors.
- [ ] Unauthenticated requests to `/api/uptime/*` are rejected with `401`, invalid payloads or IDs return `400` field/validation errors, and missing records return `404`, verified via integration tests through the HTTP API seam.

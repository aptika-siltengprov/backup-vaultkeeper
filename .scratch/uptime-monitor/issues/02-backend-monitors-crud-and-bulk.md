# 02: Backend — Monitors CRUD, Secret Masking, Tags & Bulk Actions API

**What to build:** Provide authenticated REST endpoints to create, read, update, delete, filter, pause/resume, and bulk-manage **Monitor**s (`http`, `tcp`, `dns`, `ssl`) with composable **Assertion** validation, AES-256-GCM credential encryption at rest, **Secret Masking** on reads, and independent Uptime tags.

**Blocked by:** 01: Backend — Uptime Schema, Projects & Services CRUD API

**Status:** ready-for-agent

- [x] Authenticated operators can create, read, update, and delete **Monitor**s of type `http`, `tcp`, `dns`, and `ssl` via `/api/uptime/monitors`, enforcing type-specific validation (URLs, hostnames, ports, intervals $\ge 30\text{s}$, timeouts, retries, failure thresholds, and composable HTTP **Assertion** rules).
- [x] A **Monitor**'s `type` (`http`, `tcp`, `dns`, `ssl`) is immutable after creation; attempts to change `type` on update return a `400` validation error.
- [x] HTTP authentication credentials (`bearer`, `api_key`, `basic`) are encrypted at rest using AES-256-GCM (`BETTER_AUTH_SECRET`), masked via **Secret Masking** in all API responses, and preserved when an update omits or sends masked secret placeholders.
- [x] Operators can assign an optional `environment` label and multiple freeform tags to a **Monitor** (persisted in `uptime_tags` and `uptime_monitor_tags`), and list all uptime tags via `GET /api/uptime/tags`.
- [x] `GET /api/uptime/monitors` supports filtering by `search`, `state` (**Monitor State**), `projectId`, `serviceId`, `environment`, `tag`, and `type`.
- [x] Operators can pause and resume individual **Monitor**s (`POST /api/uptime/monitors/:monitorId/pause` and `/resume`, transitioning **Monitor State** to `PAUSED` or `UNKNOWN` and clearing any queued check) and execute bulk operations (`pause`, `resume`, `delete`, `set_tags`) via `POST /api/uptime/monitors/bulk`.
- [x] All endpoints and edge cases are verified via HTTP integration tests.

# Uptime Monitoring Specification

Status: ready-for-agent

## Problem Statement

As a self-hosted infrastructure operator running multiple web applications, APIs, databases, and public endpoints, I currently have no unified, self-hosted way inside Vaultkeeper to continuously verify whether all of my services are reachable, healthy, and performing within acceptable latency thresholds. When an endpoint slows down, returns invalid payloads, suffers a TLS certificate expiration, or goes offline, I cannot see real-time health across my projects, distinguish critical outages from non-critical component failures, or inspect historical response-time trends (such as P95 latency) and incident timelines in one place.

## Solution

Add an independent, centralized **Uptime Monitoring** feature to Vaultkeeper that continuously probes configured endpoints and answers *"Are all my applications healthy right now?"*

The feature organizes checks into a three-tier hierarchy—**Project** → **Service** → **Monitor**—stored in independent SQLite tables with no coupling to Backup Management (`App`s). Operators configure four types of **Monitor**s (`http` with composable **Assertion**s, `tcp`, `dns`, and `ssl`) with customizable intervals (30s, 1m, 5m, 10m), timeouts, retries, environments, tags, and criticality flags.

A 10-second scheduler loop dispatches due checks into an SQLite-backed durable job queue with lease locking to prevent overlapping checks. A standalone **Monitoring Worker** process executes probes behind Vaultkeeper's DNS-resolving SSRF guard, records detailed timing metrics (DNS, TCP, TLS, TTFB, total latency), evaluates **Assertion**s, transitions **Monitor State**s (`UP`, `DEGRADED`, `DOWN`, `UNKNOWN`, `PAUSED`), and automatically opens and resolves **Incident**s after consecutive failed **Check Cycle**s. Raw check results are retained for 14 days for high-resolution diagnostics, while hourly rollup metrics (`min`, `max`, `avg`, `p95`, uptime percentage) are retained for 1 year.

## User Stories

### Organization: Projects, Services, Environments & Tags

1. As an operator, I want to create a **Project** with a name, description, and slug/identifier, so that I can group all uptime monitoring for a product or system under one top-level container.
2. As an operator, I want to edit or delete a **Project**, so that I can keep my project catalog accurate as systems evolve.
3. As an operator, I want to create a **Service** inside a **Project** (such as "Frontend", "Backend API", or "Auth Service"), so that I can logically group related **Monitor**s by application tier.
4. As an operator, I want to edit or delete a **Service** within a **Project**, so that I can reorganize components without recreating the entire project.
5. As an operator, I want to see the aggregate health state of each **Project** and **Service** driven strictly by its **Critical Monitor**s (`DOWN` > `UNKNOWN` > `DEGRADED` > `UP`), so that a failing non-critical endpoint does not make an entire **Project** or **Service** appear down.
6. As an operator, I want to assign an optional environment label (`Production`, `Staging`, `Development`, or a custom value) to a **Monitor**, so that I can distinguish production checks from non-production checks without adding a rigid hierarchy level.
7. As an operator, I want to attach multiple freeform tags to a **Monitor** (stored independently of Backup `App` tags), so that I can cross-cut and filter monitors by categories like `customer-facing` or `payment`.

### Monitor Configuration & Probe Types

8. As an operator, I want to create an `http` **Monitor** with a target URL, HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`), custom query parameters, custom request headers, and an optional JSON or raw request body, so that I can monitor both simple web pages and complex API endpoints.
9. As an operator, I want an `http` **Monitor** to default to accepting HTTP status codes `200–299`, following up to 10 redirects, and verifying TLS certificates, so that standard web checks work out of the box with minimal setup.
10. As an operator, I want to configure custom accepted HTTP status code ranges (e.g., expecting `401` on an unauthenticated endpoint or `200,204`), so that endpoints with non-200 healthy responses are accurately monitored.
11. As an operator, I want to configure HTTP authentication on a **Monitor** (Bearer token, API key in header or query, or Basic Auth username/password), so that protected endpoints can be probed.
12. As an operator, I want all **Monitor** authentication secrets to be encrypted at rest with AES-256-GCM and protected with **Secret Masking** in API responses, so that credentials can never be leaked through the UI, logs, or API reads after saving.
13. As an operator, I want to rotate or replace stored credentials on an existing **Monitor** without having to re-enter unchanged configuration fields, so that secret rotation is safe and convenient.
14. As an operator, I want to attach zero or more composable **Assertion**s to an `http` **Monitor**—including keyword exists, keyword does not exist, regular expression match, response header match, and JSONPath expected value (e.g., `$.status == "ok"` and `$.database == "connected"`)—so that I can verify application-level health beyond a `200 OK` status code.
15. As an operator, I want to create a `tcp` **Monitor** with a hostname/IP and port, so that I can verify reachability of public TCP services.
16. As an operator, I want to create a `dns` **Monitor** with a hostname, record type (`A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`), and optional expected resolved value, so that I can detect DNS misconfigurations or resolution failures.
17. As an operator, I want to create an `ssl` **Monitor** for a hostname and port (default `443`), so that I can validate the TLS certificate chain and track days remaining until certificate expiration.
18. As an operator, I want to configure the check interval per **Monitor** (presets for `30s`, `1m` default, `5m`, `10m`, or custom seconds $\ge 30$), so that critical services are checked frequently while lower-priority endpoints are checked less often.
19. As an operator, I want to configure the request timeout (default `10s`), in-cycle retry attempts (default `1`), retry interval (default `5s`), and consecutive failure threshold (default `2` failed **Check Cycle**s) per **Monitor**, so that transient network blips do not cause false outages.
20. As an operator, I want to mark each **Monitor** as a **Critical Monitor** (`critical: true` or `false`), so that I control whether its state impacts parent **Service** and **Project** health.
21. As an operator, I want the **Monitor** creation form to show basic settings upfront (`Project`, `Service`, type, URL/host, interval, criticality) and collapse advanced settings (timeouts, retries, headers, auth, **Assertion**s, thresholds) in an expandable section, so that common monitors remain fast and simple to create.

### Scheduling, Queueing, Execution & Security

22. As an operator, I want a central scheduler to evaluate due **Monitor**s every 10 seconds and enqueue checks into a durable SQLite job queue, so that 30-second and 1-minute intervals execute reliably without spawning hundreds of in-memory timers.
23. As an operator, I want the scheduler to automatically skip queuing a **Monitor** if an existing check for that **Monitor** is already `pending` or `running` (with a 60-second lease expiration to recover stuck jobs), so that slow targets never cause overlapping concurrent checks.
24. As an operator, I want an independent **Monitoring Worker** process to claim queued checks and execute network probes outside the web API process, so that probe I/O never blocks dashboard responsiveness.
25. As an operator, I want every outbound check (`http`, `tcp`, `dns`, `ssl`), including every HTTP redirect hop and retry, to pass through Vaultkeeper's DNS-resolving SSRF guard blocking loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks, link-local (`169.254.0.0/16`), and metadata endpoints, so that the monitoring worker cannot be abused to scan internal networks.
26. As an operator, I want each **Check Cycle** to capture diagnostic metrics—check status, HTTP status code, total response time, DNS lookup time, TCP connection time, TLS handshake time, TTFB, response size in bytes, per-**Assertion** pass/fail results, and error message—while discarding raw response bodies after in-memory assertion evaluation, so that I can diagnose why a check failed without bloating database storage.

### Monitor States & Incidents

27. As an operator, I want each **Monitor** to accurately reflect one of five **Monitor State**s (`UP`, `DEGRADED`, `DOWN`, `UNKNOWN`, `PAUSED`), so that the operational meaning of every state is unambiguous.
28. As an operator, I want a **Monitor** to enter `DEGRADED` when its check succeeds functionally but its response time exceeds its configured `degraded_threshold_ms` (or, for `ssl` monitors, when the certificate expires within the configured warning window, default 14 days), so that I can spot slowdowns and expiring certificates before a hard outage occurs.
29. As an operator, I want a per-**Monitor** option (`incident_on_degraded`, default `false`) to control whether entering `DEGRADED` opens a warning **Incident**, so that latency-sensitive services can track degradation formally.
30. As an operator, I want a **Monitor** to transition to `DOWN` and automatically open an **Incident** only after reaching its configured consecutive failed **Check Cycle** threshold (default `2`), so that single failed requests do not create noisy incidents.
31. As an operator, I want a **Monitor** to immediately transition back to `UP` and automatically resolve its active **Incident** (recording `resolved_at` and total duration) on the first successful **Check Cycle**, so that recovery is reflected immediately.
32. As an operator, I want a **Monitor** to automatically transition to `UNKNOWN` if no check result has been recorded within $3\times$ its configured interval, so that stale or unmonitored services are never falsely displayed as `UP`.
33. As an operator, I want to manually create, update notes/timeline entries on, and manually resolve an **Incident**, so that I can document operational context alongside automated detection events.
34. As an operator, I want to view an **Incident**'s chronological timeline (failure detected, incident opened, manual notes, service recovered, incident resolved), so that I can review the exact sequence of events during post-mortems.

### Bulk Operations & Pause/Resume

35. As an operator, I want to pause and resume an individual **Monitor** (setting its **Monitor State** to `PAUSED` and stopping scheduled checks until resumed), so that I can intentionally disable checks for decommissioned or unready endpoints.
36. As an operator, I want to select multiple **Monitor**s in the monitor list and perform bulk actions—Pause, Resume, Delete (with confirmation), and Edit Tags—so that I can manage dozens or hundreds of monitors efficiently.

### Dashboards, Explorer, Analytics & Self-Monitoring

37. As an operator, I want a dedicated **Uptime** navigation section in the sidebar with **Overview**, **Projects**, **Monitors**, and **Incidents**, so that I can navigate uptime workflows cleanly alongside Backup Management.
38. As an operator, I want the **Uptime Overview** dashboard to immediately show total monitors, counts by **Monitor State** (`UP`, `DEGRADED`, `DOWN`, `UNKNOWN`, `PAUSED`), overall fleet uptime percentage, **Project** health cards, active **Incident**s, recent recoveries, SSL certificate expiration warnings, and response-time trends, so that I can assess system health at a glance.
39. As an operator, I want the **Uptime Overview** dashboard to display **Self-Monitoring** metrics—Scheduler health (last tick age), Worker health (last heartbeat age), Queue depth, Queue delay, and last check execution timestamp—so that I know the monitoring engine itself is healthy and not backlogged.
40. As an operator, I want a **Global Monitor Explorer** (defaulting to a data table with an optional card view) supporting search and filters by **Monitor State**, **Project**, **Service**, environment, tag, and monitor type, so that I can quickly locate any monitor across the fleet.
41. As an operator, I want a **Monitor Detail** view showing current state, uptime percentage (24h, 7d, 30d, 1y), latency statistics (current, average, min, max, P95), response-time breakdown charts (DNS, TCP, TLS, TTFB, total), recent **Check Cycle** results with **Assertion** outcomes, and the monitor's **Incident** history, so that I can deeply inspect any endpoint's reliability and performance.
42. As an operator, I want raw check results older than 14 days to be automatically aggregated into hourly rollup records (`min`, `max`, `avg`, `p95`, check counts, uptime percentage) and retained for 1 year while raw rows >14 days are pruned daily, so that long-term analytics remain fast and database size stays bounded.

## Implementation Decisions

### 1. Domain Isolation & Authentication
- The Uptime Monitoring domain (`projects`, `services`, `monitors`, `uptime_tags`, `monitor_tags`, `uptime_check_queue`, `monitor_check_results`, `monitor_hourly_metrics`, `incidents`, `incident_events`, `uptime_system_heartbeats`) is stored in SQLite (`db-init-service.ts`) with zero foreign keys to the Backup Management tables (`apps`, `storage_targets`, `backup_jobs`).
- All `/api/uptime/*` routes are protected by the existing `requireAuth` session middleware. Multi-role RBAC (`Admin` / `Editor` / `Viewer`) is not used; any authenticated user has full access.

### 2. Database Schema Shape
All schema additions are applied idempotently in the database initialization service:

```sql
-- Organization
CREATE TABLE IF NOT EXISTS uptime_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uptime_services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES uptime_projects(id) ON DELETE CASCADE
);

-- Monitors
CREATE TABLE IF NOT EXISTS uptime_monitors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('http', 'tcp', 'dns', 'ssl')),
  state TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK(state IN ('UP', 'DEGRADED', 'DOWN', 'UNKNOWN', 'PAUSED')),
  critical INTEGER NOT NULL DEFAULT 1, -- 1 = Critical Monitor, 0 = Non-critical
  environment TEXT,
  interval_seconds INTEGER NOT NULL DEFAULT 60,
  timeout_ms INTEGER NOT NULL DEFAULT 10000,
  retry_attempts INTEGER NOT NULL DEFAULT 1,
  retry_interval_ms INTEGER NOT NULL DEFAULT 5000,
  failure_threshold INTEGER NOT NULL DEFAULT 2,
  degraded_threshold_ms INTEGER,
  incident_on_degraded INTEGER NOT NULL DEFAULT 0,
  -- Target & Type-specific config
  target_url TEXT,
  target_host TEXT,
  target_port INTEGER,
  http_method TEXT DEFAULT 'GET',
  http_headers_json TEXT,
  http_body TEXT,
  http_body_type TEXT DEFAULT 'none' CHECK(http_body_type IN ('none', 'json', 'raw')),
  http_accepted_status_codes TEXT DEFAULT '200-299',
  http_follow_redirects INTEGER NOT NULL DEFAULT 1,
  http_max_redirects INTEGER NOT NULL DEFAULT 10,
  http_verify_tls INTEGER NOT NULL DEFAULT 1,
  auth_type TEXT DEFAULT 'none' CHECK(auth_type IN ('none', 'bearer', 'api_key', 'basic')),
  auth_config_encrypted TEXT, -- AES-256-GCM encrypted JSON payload
  assertions_json TEXT, -- Composable Assertion definitions
  dns_record_type TEXT DEFAULT 'A',
  dns_expected_value TEXT,
  ssl_warn_days INTEGER DEFAULT 14,
  -- Runtime tracking
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_checked_at TEXT,
  last_response_time_ms REAL,
  ssl_expires_at TEXT,
  ssl_days_remaining INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES uptime_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES uptime_services(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS uptime_tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS uptime_monitor_tags (
  monitor_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (monitor_id, tag_id),
  FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id) REFERENCES uptime_tags(id) ON DELETE CASCADE
);

-- Durable Job Queue
CREATE TABLE IF NOT EXISTS uptime_check_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  monitor_id INTEGER NOT NULL UNIQUE, -- Enforces at most 1 active queue entry per monitor
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'running')),
  scheduled_at TEXT NOT NULL,
  leased_until TEXT,
  worker_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
);

-- Raw Execution Results (retained 14 days)
CREATE TABLE IF NOT EXISTS uptime_check_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  monitor_id INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('UP', 'DEGRADED', 'DOWN')),
  status_code INTEGER,
  response_time_ms REAL,
  dns_time_ms REAL,
  tcp_time_ms REAL,
  tls_time_ms REAL,
  ttfb_ms REAL,
  response_size_bytes INTEGER,
  assertions_result_json TEXT,
  error_message TEXT,
  checked_at TEXT NOT NULL,
  FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_uptime_results_monitor_checked
  ON uptime_check_results(monitor_id, checked_at DESC);

-- Hourly Rollups (retained 1 year)
CREATE TABLE IF NOT EXISTS uptime_hourly_metrics (
  monitor_id INTEGER NOT NULL,
  hour_bucket TEXT NOT NULL, -- ISO UTC hour start e.g. '2026-11-12T14:00:00.000Z'
  total_checks INTEGER NOT NULL,
  up_checks INTEGER NOT NULL,
  degraded_checks INTEGER NOT NULL,
  down_checks INTEGER NOT NULL,
  uptime_pct REAL NOT NULL,
  min_response_ms REAL,
  max_response_ms REAL,
  avg_response_ms REAL,
  p95_response_ms REAL,
  PRIMARY KEY (monitor_id, hour_bucket),
  FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
);

-- Incidents & Timeline
CREATE TABLE IF NOT EXISTS uptime_incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  monitor_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'down' CHECK(severity IN ('down', 'degraded')),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved')),
  source TEXT NOT NULL DEFAULT 'auto' CHECK(source IN ('auto', 'manual')),
  started_at TEXT NOT NULL,
  resolved_at TEXT,
  duration_seconds INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (monitor_id) REFERENCES uptime_monitors(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS uptime_incident_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incident_id INTEGER NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('detected', 'opened', 'note', 'recovered', 'resolved')),
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (incident_id) REFERENCES uptime_incidents(id) ON DELETE CASCADE
);

-- Self-Monitoring Heartbeats
CREATE TABLE IF NOT EXISTS uptime_system_heartbeats (
  component TEXT PRIMARY KEY CHECK(component IN ('scheduler', 'worker')),
  last_heartbeat_at TEXT NOT NULL,
  last_execution_at TEXT,
  metadata_json TEXT
);
```

### 3. Composable HTTP Assertions Model
- `assertions_json` stores a JSON array of typed **Assertion** objects validated via Zod:
  - `status_code`: matches against configured status code ranges (e.g. `200-299`, `200,204`).
  - `keyword_present`: response body text contains target substring.
  - `keyword_absent`: response body text does not contain target substring.
  - `regex`: response body matches regular expression (bounded execution / safe evaluation).
  - `header`: response header key equals or contains expected value.
  - `jsonpath`: evaluates dot/bracket path (e.g. `$.status`, `$.data.items[0].id`) against parsed JSON body with operator (`eq`, `neq`, `contains`, `gt`, `lt`, `exists`).

### 4. Scheduler, Durable Queue & Standalone Worker Process
- **Scheduler Loop**: A 10-second tick loop evaluates all non-`PAUSED` **Monitor**s:
  - Enqueues due **Monitor**s (`last_checked_at IS NULL` or `now - last_checked_at >= interval_seconds`) into `uptime_check_queue` using `INSERT OR IGNORE` (since `monitor_id` is `UNIQUE`).
  - Reclaims expired queue leases (`status = 'running' AND leased_until < now`) back to `pending`.
  - Transitions any active **Monitor** whose `last_checked_at` is older than $3 \times \text{interval\_seconds}$ to `UNKNOWN`.
  - Updates `uptime_system_heartbeats` for `scheduler`.
  - Runs the daily rollup & retention cleanup task (aggregating `uptime_check_results` into `uptime_hourly_metrics`, deleting raw rows older than 14 days, and deleting hourly rollups older than 365 days).
- **Standalone Worker Process (`uptime-worker.ts`)**:
  - Polls `uptime_check_queue` and atomically claims batches of `pending` jobs within a synchronous SQLite transaction (`status = 'running'`, `leased_until = now + 60s`).
  - Executes each **Check Cycle** asynchronously outside the transaction:
    - Validates target hostname/IP via the DNS-resolving SSRF guard before initial connection, on every redirect hop, and on retries.
    - Performs up to `retry_attempts` immediate retries spaced by `retry_interval_ms` if a probe fails before concluding the **Check Cycle**.
    - Captures timing phases (`dns_time_ms`, `tcp_time_ms`, `tls_time_ms`, `ttfb_ms`, `response_time_ms`) and evaluates **Assertion**s.
  - Persists the final **Check Cycle** result in a synchronous transaction:
    - Inserts into `uptime_check_results` and updates the current hour's `uptime_hourly_metrics` bucket (computing exact P95 over the hour's samples).
    - Evaluates state transitions:
      - If check failed: increments `consecutive_failures`. If `consecutive_failures >= failure_threshold`, transitions **Monitor State** to `DOWN` and opens an automatic **Incident** (if none is currently `open`) with `detected` and `opened` timeline events.
      - If check succeeded but `response_time_ms > degraded_threshold_ms` (or `ssl_days_remaining <= ssl_warn_days`): resets `consecutive_failures = 0`, sets **Monitor State** to `DEGRADED`, and opens a `degraded` **Incident** if `incident_on_degraded = 1` (resolving any `down` incident or downgrading appropriately).
      - If check succeeded normally: resets `consecutive_failures = 0`, transitions **Monitor State** to `UP`, and resolves any open automatic **Incident** (recording `resolved_at`, `duration_seconds`, and `recovered`/`resolved` timeline events).
    - Removes the completed entry from `uptime_check_queue` and updates `uptime_system_heartbeats` for `worker`.
- **Deployment & Dev Runner**:
  - `compose.yaml` and `compose.prod.yaml` gain a `worker` service running `node dist/uptime-worker.js` sharing the SQLite volume.
  - `Makefile` (`make dev`) and `apps/backend/package.json` (`dev:worker`) run the worker alongside backend, frontend, and scheduler.

### 5. Backend API Contracts (`/api/uptime/*`)
All endpoints require authenticated session (`requireAuth`) and use `parseOrThrow` / `parseId`:
- `GET /api/uptime/overview` — Fleet summary counts by **Monitor State**, overall uptime %, active **Incident**s, **Project** health summaries, SSL expiry warnings, response-time trend series, and **Self-Monitoring** status (`scheduler`, `worker`, queue depth, max queue delay).
- `GET /api/uptime/projects`, `POST /api/uptime/projects`, `GET /api/uptime/projects/:projectId`, `PUT /api/uptime/projects/:projectId`, `DELETE /api/uptime/projects/:projectId` — CRUD for **Project**s with nested **Service**s and critical-driven aggregate health.
- `POST /api/uptime/projects/:projectId/services`, `PUT /api/uptime/services/:serviceId`, `DELETE /api/uptime/services/:serviceId` — CRUD for **Service**s.
- `GET /api/uptime/monitors` — Global filterable monitor list (query params: `search`, `state`, `projectId`, `serviceId`, `environment`, `tag`, `type`).
- `POST /api/uptime/monitors`, `GET /api/uptime/monitors/:monitorId`, `PUT /api/uptime/monitors/:monitorId`, `DELETE /api/uptime/monitors/:monitorId` — Monitor CRUD with **Secret Masking** on `auth_config`.
- `POST /api/uptime/monitors/:monitorId/pause`, `POST /api/uptime/monitors/:monitorId/resume` — Pause/resume individual monitor.
- `POST /api/uptime/monitors/bulk` — Bulk action endpoint (`pause`, `resume`, `delete`, `set_tags`) accepting `{ monitorIds: number[], action: string, tags?: string[] }`.
- `GET /api/uptime/monitors/:monitorId/metrics` — Returns recent raw check results (24h/7d/14d) and hourly rollups (30d/90d/1y) plus summary stats (`current`, `avg`, `min`, `max`, `p95`, uptime % for 24h/7d/30d/1y).
- `GET /api/uptime/incidents`, `POST /api/uptime/incidents`, `GET /api/uptime/incidents/:incidentId`, `POST /api/uptime/incidents/:incidentId/notes`, `POST /api/uptime/incidents/:incidentId/resolve` — Incident listing (filter by `status`, `monitorId`, `projectId`), manual creation, timeline note addition, and manual resolution.
- `GET /api/uptime/tags` — List all uptime tags for filter/autocomplete selectors.

### 6. Frontend Information Architecture
- Sidebar navigation gains an **Uptime** group with four routes under `_auth`:
  - `/uptime` (**Overview**): Operational control center with KPI stat cards, **Self-Monitoring** status strip, **Project** health grid, active **Incident**s panel, SSL warnings, and fleet latency chart.
  - `/uptime/projects` & `/uptime/projects/$projectId` (**Projects & Hierarchy**): Expandable **Project** → **Service** → **Monitor** tree with critical health rollups and quick creation dialogs.
  - `/uptime/monitors` & `/uptime/monitors/$monitorId` (**Global Monitor Explorer & Detail**): DataTable with search, facet filters (**Monitor State**, **Project**, **Service**, environment, tag, type), table/card view toggle, multi-row selection for bulk operations (Pause, Resume, Delete with `ConfirmDialog`, Tag editor), create/edit modal with collapsible Advanced Settings, and detailed single-monitor analytics view.
  - `/uptime/incidents` & `/uptime/incidents/$incidentId` (**Incidents**): Active and resolved incident table, manual incident creation dialog, and incident detail timeline with note-posting and resolve actions.

## Testing Decisions

### What Makes a Good Test
Tests must verify external observable behavior through public boundaries (HTTP responses, database state transitions, rendered DOM interactions) rather than internal implementation details or private helper functions.

### Testing Seams (Highest-Possible Seams)
We will test the entire feature across **three existing high-level seams**:

1. **Backend HTTP API Seam (`buildApp()` + `supertest` + SQLite `data/test.db`)**:
   - **What it covers**: All `/api/uptime/*` endpoints, `requireAuth` enforcement, Zod payload validation, **Project**/**Service**/**Monitor** CRUD, **Critical Monitor** health rollup calculations, **Secret Masking** and encryption round-trips, bulk monitor operations, manual **Incident** creation/notes/resolution, and overview/metrics queries.
   - **Prior art**: `apps-routes.test.ts`, `storage-targets-routes.test.ts`, `backup-jobs-routes.test.ts`, `dashboard-routes.test.ts`.

2. **Scheduler & Worker Execution Seam (`executeUptimeTick()` & `processQueuedChecks()` against SQLite with mocked network probe transport)**:
   - **What it covers**: 10-second scheduler queueing, overlap prevention (skipping monitors with active `pending`/`running` jobs), 60s lease expiration recovery, stale monitor `UNKNOWN` transitions, worker probe execution (`http` assertions, `tcp`, `dns`, `ssl`), SSRF guard rejection of loopback/private/redirect targets, in-cycle retries, consecutive failure counting, `UP` / `DEGRADED` / `DOWN` transitions, automatic **Incident** opening and recovery resolution, and 14-day raw / 1-year hourly rollup pruning.
   - **Prior art**: `scheduler.test.ts`, `backup-verification-service.test.ts`, `ssrf-guard.test.ts`.

3. **Frontend Route & Interaction Seam (Testing Library + `jsdom` with mocked `src/services/` API client functions)**:
   - **What it covers**: Uptime Overview rendering, Global Monitor Explorer filtering/view switching/bulk actions, Create/Edit Monitor form with collapsible Advanced Settings and **Assertion** builder, **Project** → **Service** → **Monitor** hierarchy view, and **Incident** timeline interactions, plus unit tests for the new `src/services/uptime-*.ts` client functions.
   - **Prior art**: `apps/frontend/src/routes/_auth/**/-*.test.tsx` and `apps/frontend/src/services/*.test.ts`.

## Out of Scope

The following items from the broader concept are explicitly excluded from this specification:
- **Notifications & Delivery Queue**: Telegram, Generic Webhooks, hierarchical notification inheritance, repeated alerts, and notification delivery retries (dropped for initial release).
- **User Roles / RBAC**: `Admin`, `Editor`, and `Viewer` role separation (protected solely by authenticated login).
- **Coupling to Backup `App`s**: Foreign keys or automatic synchronization between Backup `apps` and Uptime `projects`/`services`/`monitors`.
- **Raw ICMP / Ping Monitors**: Excluded to avoid requiring `CAP_NET_RAW` root container privileges.
- **Maintenance Windows**: Scheduled one-time/recurring maintenance suppression and maintenance-adjusted uptime splits.
- **Audit Logs & External Watchdog Push**: Multi-user audit trail tables and outbound watchdog heartbeat webhooks.
- **Public Status Pages, Heartbeat/Push Monitors, Multi-Region Workers, & Synthetic Browser Monitoring**: Reserved for future phases.

## Further Notes

- Remember Better-SQLite3's synchronous transaction constraint (`apps/backend/AGENTS.md`): never pass `async` functions into `db.transaction()`. The worker must claim queue leases in a fast synchronous transaction, perform all async network/DNS/TLS probes outside any transaction, and write check results + incident transitions in a second synchronous transaction.
- All frontend icons must exclusively use `@remixicon/react` and forms must use `@tanstack/react-form` with `FieldWrapper` and `mergeErrors`.

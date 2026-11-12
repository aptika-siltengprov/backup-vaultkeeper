# 05: Backend — Incidents API, Rollup Metrics, Retention Pruning & Overview API

**What to build:** Expose REST endpoints for **Incident** management, per-monitor historical metrics & P95 analytics, the fleet **Uptime Overview** (including **Self-Monitoring** health), and the automated 14-day raw / 1-year hourly rollup retention task.

**Blocked by:** 04: Backend — Scheduler Queue Loop, Worker Process, State Machine & Auto-Incidents

**Status:** ready-for-agent

- [ ] Authenticated operators can list and filter **Incident**s (`status`, `monitorId`, `projectId`), inspect an **Incident** with its full chronological timeline (`uptime_incident_events`), manually create an **Incident**, append timeline `note` events, and manually resolve an **Incident** via `/api/uptime/incidents`.
- [ ] Check results update `uptime_hourly_metrics` buckets (`total_checks`, `up_checks`, `degraded_checks`, `down_checks`, `uptime_pct`, `min_response_ms`, `max_response_ms`, `avg_response_ms`, `p95_response_ms`), and a daily maintenance task prunes `uptime_check_results` older than 14 days and `uptime_hourly_metrics` older than 365 days.
- [ ] `GET /api/uptime/monitors/:monitorId/metrics` returns summary availability (24h, 7d, 30d, 1y uptime %), latency statistics (`current`, `avg`, `min`, `max`, `p95`), recent raw check series (with phase timings and assertion outcomes), and hourly rollup series.
- [ ] `GET /api/uptime/overview` returns fleet counts by **Monitor State** (`UP`, `DEGRADED`, `DOWN`, `UNKNOWN`, `PAUSED`), overall fleet uptime %, **Project** health summaries, active **Incident**s, recent recoveries, SSL certificate expiration warnings, response-time trend series, and **Self-Monitoring** diagnostics (`scheduler` heartbeat age, `worker` heartbeat age, queue depth, max queue delay, last execution timestamp).
- [ ] All endpoints, P95 / uptime calculations, and retention pruning logic are verified via automated backend tests.

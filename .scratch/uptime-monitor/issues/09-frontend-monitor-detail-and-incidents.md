# 09: Frontend — Monitor Detail Analytics & Incidents Management Views

**What to build:** Build the `/uptime/monitors/$monitorId` analytics detail view (latency breakdown charts, P95 stats, availability windows, recent check logs) and the `/uptime/incidents` + `/uptime/incidents/$incidentId` incident management and timeline views.

**Blocked by:** 05: Backend — Incidents API, Rollup Metrics, Retention Pruning & Overview API, 08: Frontend — Global Monitor Explorer, Bulk Actions & Create/Edit Monitor Modal

**Status:** ready-for-agent

- [ ] `/uptime/monitors/$monitorId` displays current **Monitor State**, pause/resume/edit actions, availability percentages (24h, 7d, 30d, 1y), latency cards (current, average, min, max, P95), SSL expiry status (when applicable), response-time trend/phase charts (DNS, TCP, TLS, TTFB, total), recent **Check Cycle** execution rows with expandable per-**Assertion** results, and monitor-scoped **Incident** history.
- [ ] `/uptime/incidents` displays a filterable list of active (`open`) and historical (`resolved`) **Incident**s across the fleet (filterable by status, **Project**, and **Monitor**) with a modal to manually open a new **Incident**.
- [ ] `/uptime/incidents/$incidentId` displays the **Incident** summary (severity, status, started/resolved timestamps, total duration, affected **Monitor**) and chronological event timeline (`detected`, `opened`, `note`, `recovered`, `resolved`), allowing operators to post new timeline notes and manually resolve open incidents.
- [ ] All views and interactions are verified via Testing Library route tests.

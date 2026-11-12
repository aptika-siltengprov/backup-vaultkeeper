# 08: Frontend — Global Monitor Explorer, Bulk Actions & Create/Edit Monitor Modal

**What to build:** Build the `/uptime/monitors` Global Monitor Explorer with table/card views, multi-facet filtering, multi-select bulk actions, and the Create/Edit **Monitor** modal with collapsible Advanced Settings and composable **Assertion** builder.

**Blocked by:** 02: Backend — Monitors CRUD, Secret Masking, Tags & Bulk Actions API, 06: Frontend — Uptime Sidebar Navigation, API Client Services & Overview Dashboard

**Status:** ready-for-agent

- [ ] `/uptime/monitors` defaults to a DataTable view with an optional Card view toggle, displaying each **Monitor**'s name, **Monitor State** badge, **Critical Monitor** indicator, **Project** / **Service**, environment, tags, uptime %, response time, and last check relative timestamp.
- [ ] Operators can search and filter **Monitor**s by **Monitor State**, **Project**, **Service**, environment, tag, and monitor type (`http`, `tcp`, `dns`, `ssl`), and pause/resume individual monitors inline.
- [ ] Operators can select multiple **Monitor**s and perform bulk actions: Pause, Resume, Delete (guarded by `ConfirmDialog`), and Edit Tags.
- [ ] The Create/Edit **Monitor** modal presents basic settings upfront (**Project**, **Service**, type, name, URL/host/port, interval preset/custom, environment, tags, criticality) and houses advanced settings (timeout, retries, failure threshold, degraded threshold, HTTP method/headers/body, masked authentication config, and the dynamic composable **Assertion** builder) inside a collapsible Advanced Settings section.
- [ ] In edit mode, the monitor `type` selector is disabled (matching **Immutable Type**) and masked auth secrets show placeholder hints so operators can rotate secrets or leave them unchanged.
- [ ] Table filtering, view switching, bulk operations, and form creation/editing are verified via Testing Library tests.

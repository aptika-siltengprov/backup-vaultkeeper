# 07: Frontend — Projects & Services Hierarchy Explorer

**What to build:** Build the `/uptime/projects` and `/uptime/projects/$projectId` views allowing operators to browse the **Project** → **Service** → **Monitor** hierarchy, inspect critical-driven health rollups, and create, edit, and delete **Project**s and **Service**s.

**Blocked by:** 01: Backend — Uptime Schema, Projects & Services CRUD API, 06: Frontend — Uptime Sidebar Navigation, API Client Services & Overview Dashboard

**Status:** ready-for-agent

- [ ] `/uptime/projects` displays all **Project**s with their aggregate **Critical Monitor** health badge, service/monitor counts, and quick actions to create, edit, or delete (via `ConfirmDialog`) a **Project**.
- [ ] `/uptime/projects/$projectId` displays the expandable **Service** → **Monitor** hierarchy for that **Project**, showing each **Service**'s aggregate health and each **Monitor**'s current **Monitor State**, criticality badge, response time, and last check age.
- [ ] Operators can create, edit, and delete **Service**s within a **Project** via modal dialogs using `@tanstack/react-form`, `FieldWrapper`, and `mergeErrors`, invalidating router loaders on completion.
- [ ] Empty, loading, and error states use shared placeholder components and all interactions are covered by Testing Library tests.

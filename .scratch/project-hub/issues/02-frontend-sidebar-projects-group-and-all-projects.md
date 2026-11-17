# 02: Frontend — Sidebar Projects Group and All Projects View

**Status:** ready-for-agent

**What to build:** New `features/project-hub/` with the sidebar Projects group (All Projects + Pinned) and the `/projects` All Projects view in Wide Card and Table Display Styles.

**Blocked by:** 01

- [ ] Sidebar shows a **Projects** group: `All Projects`, Pinned list (pin-time order), `+ New project` in header opening the existing `ProjectModal`/New Project dialog; flat project list and per-domain `Projects` links removed; other nav items unchanged. `app-sidebar.test.tsx` updated.
- [ ] `/projects` route renders All Projects; Display Style toggle (Wide Card default, Table) persisted in `localStorage`.
- [ ] Search (name/Key/Tag), Tag filter, sort (Name, Recently updated, Health worst-first); default Pinned first then Name.
- [ ] Project Card: header + Tasks/Backup/Uptime strips; "Not configured" with setup shortcut when a domain is unset. Table columns per spec.
- [ ] Click card/row -> detail; click strip/cell -> `?tab=` deep link; "⋯" menu: Pin, Edit, Archive, Delete, Trigger Backup when configured.
- [ ] Pin toggle updates sidebar without full reload; loading, empty, and error states use shared placeholders.
- [ ] Component and route tests for both styles, filters, sort, pin, and deep links.

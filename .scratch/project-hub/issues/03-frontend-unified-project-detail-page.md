# 03: Frontend — Unified Tabbed Project Detail Page

**Status:** ready-for-agent

**What to build:** `/projects/$projectId` becomes the single detail page with tabs `Overview · Tasks · Backups · Uptime`, reusing existing domain components 1:1 (exported through feature barrels, not copied).

**Blocked by:** 01

- [ ] Unified header: Logo, name, Key, Tags, webhook URL, aggregate health badge, Pin toggle, "⋯" (Edit, Archive/Restore, Delete); one contextual primary button per tab; archived banner disables primary actions.
- [ ] Overview: editable Markdown note + three domain summary tiles linking to their tabs.
- [ ] Tasks: Board, Table, Milestones sub-views (`view=`), task sheet via `?task=`, task detail route unchanged.
- [ ] Backups: Jobs (default; Trigger Backup card, jobs table, detail dialog, verification) and Keys (Create Key, Trigger Token generate/regenerate/reveal, keys table, Revoke); Configure Backup dialog; every current section and dialog still reachable.
- [ ] Uptime: service cards, monitor tables, Service modal (add/edit/delete) unchanged.
- [ ] Legacy search params (`?tab=board|table|milestones|overview`) map correctly; tab/view state lives in the URL.
- [ ] A 1:1 inventory checklist (section/component/action per old page) is added to the PR and verified; existing route tests (`-$projectId.*.test.tsx`) migrated and passing.

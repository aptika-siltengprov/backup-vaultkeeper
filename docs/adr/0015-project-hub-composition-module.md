# Project Hub Composition Module Above Task, Backup, and Uptime

Status: Accepted

A dedicated `project-hub` module (`apps/backend/src/modules/project-hub/` and `apps/frontend/src/features/project-hub/`) owns the unified All Projects view and the unified Project detail page, composing Task, Backup, and Uptime information. It depends on `projects`, `tasks`, `backup`, and `uptime` through their public `index.ts` barrels only; nothing depends on it. This follows ADR-0014, which keeps those four modules mutually independent and acyclic.

## Considered Options

- **Where the unified UI and aggregate data live**:
  - *Inside `projects` (rejected)*: `projects` is the core identity module that `tasks`, `backup`, and `uptime` import; importing them back would create a cycle.
  - *Per-domain pages that link to each other (rejected)*: Preserves today's three scattered UIs.
  - *New composition module above all domains (chosen)*: A leaf in the dependency graph. The backend serves curated Project Summaries in one round trip (`GET /project-hub/summaries`), and the frontend hosts the All Projects view (Wide Card and Table Display Styles) and the tabbed Project detail page, reusing domain components exported from each feature barrel.
- **Aggregating card data**:
  - *Frontend fan-out of N×3 requests (rejected)*: Slow and chatty for All Projects and the sidebar.
  - *Backend summary endpoint in the hub module (chosen)*: Each domain exposes a summary function from its barrel; the hub assembles them.
- **Pinned Projects**: Stored server-side per User so pins follow the operator across devices and work in `full` Auth Mode. Owned by the hub module because pinning is a navigation concern, not part of Project identity.
- **Routes**: `/projects` and `/projects/$projectId` are the single home. The legacy `/backups/projects/*` and `/uptime/projects/*` routes redirect to the matching tab.

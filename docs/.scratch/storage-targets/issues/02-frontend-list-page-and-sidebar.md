# Frontend — List page + sidebar navigation

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The Storage Targets list page and sidebar navigation. After this slice, the operator can navigate to `/storage-targets` and see the table.

**Route:** New TanStack Router file-based route at `/storage-targets`. Loader fetches via `GET /api/storage-targets` as deferred data.

**DataTable columns:**
- Name (text)
- Type (badge: `S3` / `Local` / `SFTP`)
- Status (badge: `Active` / `Inactive`)
- Location (computed: `endpoint/bucket` for S3, path for local, `host:port/path` for SFTP)
- Description (text, truncated)
- Actions (dropdown placeholder: Edit, Delete, Test Connection — wired in later slices)

**States:** Loading skeleton, empty state (prompt to add first target), error state.

**Page header:** "Add Target" button (modal wired in slice 04).

**Frontend service:** `fetch-storage-targets.ts` calling `GET /api/storage-targets`.

**Types:** `StorageTarget` type + snake_case → camelCase mapping in `types/index.ts`.

**Sidebar:** Add "Storage Targets" nav item after "App Keys" with a storage-themed Remix icon. Ensure route tree generation picks up the new route.

**Tests:**
- Route renders DataTable with correct columns
- Type and status badges display correctly
- Location summary computes correctly per type
- Loading skeleton, empty state, error state
- Search filters by name
- Sidebar nav item present and navigates correctly

## Acceptance criteria

- [ ] Route at `/storage-targets` renders DataTable with all columns
- [ ] Type/status badges, location summary, search, sort, pagination work
- [ ] Loading skeleton, empty state, error state implemented
- [ ] "Add Target" button rendered in header
- [ ] Frontend service + type mapping created
- [ ] Sidebar nav item added after "App Keys"
- [ ] Route tree generation includes new route
- [ ] All specified tests pass

## Blocked by

- [01-backend-list-storage-targets](./01-backend-list-storage-targets.md)

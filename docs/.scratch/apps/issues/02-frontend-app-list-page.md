# Frontend — App list page

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The read-only Apps list page. This is the first frontend slice — it establishes the route, connects to the backend list API, and renders the data in the existing DataTable component.

**Route:** Create a new TanStack Router file-based route at `/apps` under the `_auth` layout. Use the deferred data loading pattern from the datatable skill — the route loader kicks off a fetch to `GET /api/apps` and returns the promise (not awaited). The component uses `<Await>` with Suspense to handle loading.

**DataTable columns:**
- Logo: small thumbnail image, or DiceBear identicon fallback using the app name as seed (`https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed={appName}`). Non-sortable.
- Name: sortable text column
- URL: sortable text column, displayed as a link
- Status: sortable, displayed as a colored badge (`active` = green, `inactive` = muted/gray)
- Description: non-sortable, truncated if long

**DataTable features:** Enable search (searchable on name, description columns), sorting, and pagination (15 rows default per the existing convention).

**State components:**
- Loading: skeleton placeholders matching the existing Users page pattern
- Empty: dashed border container with "No apps found" message
- Error: dashed border container with error message (set as `errorComponent` on the route)

**Sidebar:** Update the existing "Apps" nav item in the sidebar from `url: '#'` to `url: '/apps'`.

**Type:** Add an `App` type to the frontend types (id, name, url, description, status, logoPath, tags array, createdAt, updatedAt).

**No create/edit/delete actions in this slice** — those come in the next slice. The page is read-only.

## Acceptance criteria

- [ ] Route renders at `/apps` under the auth layout
- [ ] DataTable displays apps with logo thumbnails (identicon fallback when no logo)
- [ ] Name and URL columns are sortable
- [ ] Status displays as a colored badge (active/inactive)
- [ ] Search filters by name and description
- [ ] Pagination works with 15 rows default
- [ ] Loading skeleton displays while data is fetching
- [ ] Empty state displays when no apps exist
- [ ] Error state displays when fetch fails
- [ ] Sidebar "Apps" link navigates to `/apps`
- [ ] App type is defined in frontend types
- [ ] Frontend route tests cover loading, empty, data, and error states

## Blocked by

- [01-backend-app-crud-api](./01-backend-app-crud-api.md)

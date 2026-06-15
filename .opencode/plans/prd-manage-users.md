# PRD: Manage User List

## Problem Statement

The application has no way to view the users that exist in the system. In `full` mode, users are created server-side (via CLI or programmatic API) due to closed registration, but there is no interface to confirm who has been created. Administrators have no visibility into the user accounts beyond querying the database directly.

## Solution

Add a "Manage User" item to the sidebar navigation that leads to a read-only data table at `/users`. The table displays each user's name and username, loaded entirely from a new backend endpoint, with frontend-side pagination.

## User Stories

1. As an authenticated user, I want to see a "Manage User" item in the sidebar, so that I can navigate to the user list.
2. As an authenticated user, I want to view a table of all users, so that I can see who has accounts in the system.
3. As an authenticated user, I want to see each user's name in the table, so that I can identify people.
4. As an authenticated user, I want to see each user's username in the table, so that I can identify their login credentials.
5. As an authenticated user, I want the table to paginate results, so that it remains usable as the user count grows.
6. As an authenticated user, I want to change the number of rows per page (15, 30, 50, 100), so that I can control how much data I see at once.
7. As an authenticated user, I want to navigate between pages (previous/next), so that I can browse through all users.
8. As an authenticated user, I want to see the current page number and total page count, so that I know where I am in the data.
9. As an authenticated user, I want to see a loading state while the user list is being fetched, so that I know the page is working.
10. As an authenticated user, I want to see an empty state when no users exist, so that I understand the table isn't broken.
11. As an unauthenticated visitor, I want to be blocked from the user list, so that user data remains protected.
12. As an unauthenticated visitor, I want to be blocked from the backend user list API, so that the data cannot be accessed programmatically.
13. As a user in password mode, I want to see the single owner in the table, so that the page works consistently regardless of auth mode.

## Implementation Decisions

### Backend: New `GET /api/users` endpoint

- A new Express router mounted at `/api/users` with a single `GET /` handler.
- Follows the existing layered pattern: route -> controller -> service.
- The service function queries all rows from the Better Auth `user` SQLite table and returns every field (id, name, email, username, image, emailVerified, createdAt, updatedAt). The frontend picks what it displays.
- Wired into the existing root API router alongside health and auth routers.

### Backend: Auth middleware for the users endpoint

- The `GET /api/users` endpoint must be protected behind authentication.
- A new auth middleware is added to `auth-service.ts` (respecting ADR #0001 — auth-service remains the sole importer of better-auth). The middleware validates the session using Better Auth's session API and rejects unauthenticated requests with 401.
- This middleware is applied to the users router, not globally, so existing public routes (health, auth config) are unaffected.

### Backend: `listUsers` added to auth-service

- A new `listUsers()` function exported from auth-service that queries all users from the SQLite `user` table.
- This respects ADR #0001: auth-service owns all database access to auth tables. The users controller delegates to this function rather than importing better-sqlite3 directly.

### Frontend: New `/users` route

- A new route under the `_auth` layout route, inheriting session-based auth guard (redirect to `/login` if unauthenticated).
- Uses TanStack Router file-based routing. Route tree auto-generates.
- The route component fetches all users from `GET /api/users` on load and passes the data to the DataTable component.

### Frontend: Data table with TanStack Table

- Column definitions define two columns: Name and Username. No row actions.
- The DataTable component uses `@tanstack/react-table` with `getCoreRowModel` and `getPaginationRowModel`.
- Requires installing the shadcn `table` and `select` UI components, and the `@tanstack/react-table` package.

### Frontend: Pagination controls

- A custom pagination component following the shadcn data table guide's reusable pagination pattern.
- Page size options: 15, 30, 50, 100. Default page size: 15.
- Controls include: rows-per-page selector (Select component), page X of Y display, previous/next buttons.
- First/last page buttons omitted for simplicity (can add later).

### Frontend: Sidebar navigation

- A new flat item "Manage User" added to the sidebar's `navMain` array alongside Dashboard, Apps, and Api Keys.
- The item is visible in both auth modes (password and full).

### API response shape

```ts
// GET /api/users response
type UserResponse = {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}
// Endpoint returns UserResponse[]
```

## Testing Decisions

### What makes a good test

Tests verify external behavior, not implementation details. Backend tests verify HTTP responses (status codes, response shape). Frontend tests verify what the user sees in the rendered output. No tests assert on internal function calls, variable states, or DOM structure.

### Backend: HTTP-level tests (primary seam)

- Use `buildApp()` + supertest, mirroring `auth-routes.full.test.ts`.
- Test that unauthenticated `GET /api/users` returns 401.
- Test that authenticated `GET /api/users` returns 200 with an array of user objects containing expected fields.
- Auth mode is not tested in both variants — the endpoint behavior is identical regardless of mode.

### Backend: Service-level tests

- Test the `listUsers()` function from auth-service directly against the SQLite database.
- Seed test users, call `listUsers()`, verify the returned array shape and content.
- Mirrors `auth-service.test.ts` patterns.

### Frontend: Route-level component tests

- Render the users route within a TanStack Router test harness, mirroring `-auth.test.tsx`.
- Mock the `fetch` call to `GET /api/users`.
- Verify the table renders with user data (name and username columns visible).
- Verify loading state displays while data is being fetched.
- Verify empty state displays when the API returns an empty array.

## Out of Scope

- Row actions (edit, delete, reset password) — may be added later.
- Server-side pagination — frontend loads all users and paginates client-side.
- Sorting and filtering — may be added later.
- Column visibility toggles.
- Row selection (checkboxes).
- User detail pages or drill-down.
- Role-based access control for the user list — any authenticated user can see it.
- Hiding the sidebar item in password mode.
- Creating, editing, or deleting users through the UI.
- Displaying email, image, or other user fields beyond name and username.

## Further Notes

- The sidebar currently passes hardcoded user data (`shadcn`, `m@example.com`) to the NavUser component. This is unrelated to the user list and is not addressed by this PRD.
- In password mode, the user list will always show exactly one row (the owner). The page still functions correctly — it's just uninteresting.
- The `@tanstack/react-table` package is a new dependency. It is the standard table library used by the shadcn data table guide.
- The shadcn `table` and `select` UI components are not yet installed and must be added before the DataTable can be built.

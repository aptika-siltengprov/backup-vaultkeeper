Status: ready-for-agent

## What to build

Two frontend resilience gaps — navigating to an unknown URL shows a blank page, and unhandled errors at the app level crash to a white screen.

### Part A: 404 catch-all route

TanStack Router has no catch-all route configured. When a user navigates to a URL that doesn't match any defined route, the page is blank (no content, no navigation, no way to recover).

Add a catch-all route (TanStack Router's `"$"` path segment or `notFoundComponent` on the root route) that renders a friendly 404 page:
- Clear "Page not found" message
- Brief explanation ("The page you're looking for doesn't exist or has been moved")
- A "Go to Dashboard" button that navigates to `/`
- Consistent styling with the rest of the app (same fonts, colors, layout)

The 404 page should be visible both for authenticated users (within the `_auth` layout, showing the sidebar) and unauthenticated users (if they visit a non-existent path that isn't protected).

### Part B: Global error boundary

`__root.tsx` has no `errorComponent`. When an unhandled error occurs during route loading or rendering, the user sees either a white screen or React's default error overlay (in dev mode only — in production, just a blank page).

Add an `errorComponent` to the root route that:
- Shows a clear "Something went wrong" message
- Displays the error message (in dev mode) or a generic message (in production)
- Provides a "Try again" button that calls `router.invalidate()` or `window.location.reload()`
- Provides a "Go to Dashboard" button as an escape hatch
- Is styled consistently with the app

### Tests

- Navigating to `/nonexistent` renders the 404 page with a link back to home
- 404 page shows sidebar for authenticated users
- 404 page redirects to login for unauthenticated users (if within `_auth` layout)
- Throwing an error in a route loader renders the global error component
- Error component shows "Try again" button that recovers the app

## Acceptance criteria

- [ ] Unknown URLs render a friendly 404 page with navigation back to home
- [ ] 404 page is styled consistently with the rest of the app
- [ ] `__root.tsx` has an `errorComponent` for unhandled errors
- [ ] Error component shows actionable message and recovery buttons
- [ ] Error component shows detailed error in dev mode, generic message in production
- [ ] Tests cover 404 rendering and error boundary behavior

## Blocked by

None - can start immediately

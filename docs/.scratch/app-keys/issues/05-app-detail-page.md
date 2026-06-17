Status: ready-for-agent

## What to build

Create the App Detail page — a new route that displays App information and a keys management table for a specific App. This is the central hub for App Key management.

**New route:**

Create a new TanStack Router file-based route at `/apps/:id` (e.g., `_auth/apps/$appId.tsx`). The route loader fetches both the App data (`GET /api/apps/:id`) and its keys (`GET /api/apps/:id/keys`) as deferred data.

**App information section:**

Display the App's name, URL (as a clickable link), description, status badge, tags (as badges), and logo (with DiceBear identicon fallback). This is a read-only display — editing still happens via the existing modal on the Apps list page.

**Keys table:**

A DataTable showing all keys for this App with columns:
- Label (text)
- Key prefix (monospace text, e.g., `mw_7f3a...`)
- Status (badge: "Active" for non-revoked, "Revoked" for revoked)
- Last used (relative time, or "Never" if null)
- Created (date)
- Actions (revoke button for active keys — the actual revoke behavior is wired in issue 07)

Include loading skeleton, empty state ("No keys yet"), and error state.

Add a "Create Key" button above the keys table (the actual dialog is wired in issue 06).

**Navigation:**

The page should be reachable via the browser URL and will be linked from the Apps list row action (issue 08) and the global keys page (issue 09).

**Tests:**

- Route loads and displays App information correctly
- Keys table renders with correct columns and data
- Loading skeleton renders while fetching
- Empty state displays when App has no keys
- Error state displays on fetch failure
- "Create Key" button is visible
- Status badges display correctly (Active/Revoked)

## Acceptance criteria

- [ ] New route at `/apps/:id` renders App info section and keys table
- [ ] Route loader fetches App data and keys as deferred data
- [ ] Keys table displays label, prefix, status, last used, created columns
- [ ] Loading skeleton, empty state, and error state implemented
- [ ] "Create Key" button rendered above the table
- [ ] Revoke action column rendered for active keys
- [ ] All specified tests pass

## Blocked by

- [03-key-list-revoke-api](./03-key-list-revoke-api.md)

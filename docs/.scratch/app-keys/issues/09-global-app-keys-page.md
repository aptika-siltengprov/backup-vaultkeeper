Status: ready-for-agent

## What to build

Create the global App Keys overview page and update the sidebar navigation to point to it. This page shows all keys across all Apps in a single table.

**New route:**

Create a new TanStack Router file-based route (e.g., `_auth/app-keys.tsx`). The route loader fetches all keys via `GET /api/app-keys` as deferred data.

**Keys table:**

A DataTable showing all keys across all Apps with columns:
- App name (clickable — navigates to `/apps/:id` for that App's detail page)
- Label (text)
- Key prefix (monospace text, e.g., `mw_7f3a...`)
- Status (badge: "Active" for non-revoked, "Revoked" for revoked)
- Last used (relative time, or "Never" if null)
- Created (date)
- Actions (revoke button for active keys)

Searchable by App name and key label (add both to `searchableColumns`).

**Revoke action:**

Active keys show a "Revoke" action that opens the `ConfirmDialog` (same pattern as issue 07). On confirm, call `DELETE /api/apps/:appId/keys/:keyId` and refresh the table. Reuse the `revoke-app-key` service function from issue 07.

**No creation:**

This page does NOT have a "Create Key" button. Key creation only happens from the App Detail page where the App context is clear.

**Sidebar update:**

Update the existing "Api Keys" sidebar entry in `app-sidebar.tsx` to point to the new global keys page route (currently it points to `/about` as a placeholder).

**Tests:**

- Route loads and renders the keys table
- Table displays keys from multiple Apps with App name column
- App name is clickable and navigates to the App Detail page
- Search filters by App name and key label
- Revoke action works (opens confirmation, calls API, refreshes table)
- No "Create Key" button is present
- Loading skeleton, empty state, and error state work
- Sidebar "Api Keys" link points to the correct route

## Acceptance criteria

- [ ] New global App Keys route renders all keys across all Apps
- [ ] Table columns: App name (clickable), label, prefix, status, last used, created, actions
- [ ] Search works on App name and key label
- [ ] Revoke action with confirmation dialog works for active keys
- [ ] No "Create Key" button on this page
- [ ] App name click navigates to `/apps/:id`
- [ ] Sidebar "Api Keys" entry updated to point to the new route
- [ ] Loading skeleton, empty state, and error state implemented
- [ ] All specified tests pass

## Blocked by

- [03-key-list-revoke-api](./03-key-list-revoke-api.md)
- [07-key-revocation-ui](./07-key-revocation-ui.md)

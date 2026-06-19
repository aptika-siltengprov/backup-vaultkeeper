# Frontend — Test connection action

Status: implemented

## Parent

[PRD](../prd.md)

## What to build

Wire the "Test Connection" row action to the test endpoint. After this slice, the operator can click test and see a toast result.

**Test flow:**
- "Test Connection" row action calls `POST /api/storage-targets/:id/test`
- Loading state on the action item while request is in progress (spinner icon)
- On success: green toast "Connection successful"
- On failure: red toast with error message (UI handles both states even though backend always succeeds for now)

**Frontend service:** `test-storage-target.ts` calling `POST /api/storage-targets/:id/test`.

**Tests:**
- "Test Connection" action calls test endpoint
- Loading state displays while in progress
- Success shows green toast
- Failure shows red toast

## Acceptance criteria

- [x] "Test Connection" row action calls test endpoint
- [x] Loading state on action while in progress
- [x] Success/failure toasts display correctly
- [x] Frontend service function created
- [x] All specified tests pass

## Blocked by

- [02-frontend-list-page-and-sidebar](./02-frontend-list-page-and-sidebar.md)
- [11-backend-test-connection](./11-backend-test-connection.md)

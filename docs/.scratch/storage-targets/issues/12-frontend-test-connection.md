# Frontend — Test connection action

Status: ready-for-agent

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

- [ ] "Test Connection" row action calls test endpoint
- [ ] Loading state on action while in progress
- [ ] Success/failure toasts display correctly
- [ ] Frontend service function created
- [ ] All specified tests pass

## Blocked by

- [02-frontend-list-page-and-sidebar](./02-frontend-list-page-and-sidebar.md)
- [11-backend-test-connection](./11-backend-test-connection.md)

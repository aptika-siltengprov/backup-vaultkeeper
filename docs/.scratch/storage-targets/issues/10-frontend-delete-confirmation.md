# Frontend — Delete confirmation

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Wire the "Delete" row action to the existing ConfirmDialog. After this slice, the operator can delete a target with a confirmation step.

**Delete flow:**
- "Delete" row action opens the existing `ConfirmDialog` component
- Title: "Delete Storage Target"
- Description: "Are you sure you want to delete \"{target name}\"? This action cannot be undone."
- Confirm button: "Delete"
- On confirm: call `DELETE /api/storage-targets/:id`
- On success: `router.invalidate()` refreshes table (target disappears)
- Show toast feedback on success/failure

**Frontend service:** `delete-storage-target.ts` calling `DELETE /api/storage-targets/:id`.

**Tests:**
- "Delete" action opens ConfirmDialog with correct target name
- Confirming calls API, refreshes table on success
- Canceling dismisses dialog
- Error toast on failure

## Acceptance criteria

- [ ] "Delete" row action opens ConfirmDialog
- [ ] Confirming delete calls API, refreshes table
- [ ] Canceling dismisses without side effects
- [ ] Toast feedback on success/failure
- [ ] Frontend service function created
- [ ] All specified tests pass

## Blocked by

- [02-frontend-list-page-and-sidebar](./02-frontend-list-page-and-sidebar.md)
- [09-backend-delete-target](./09-backend-delete-target.md)

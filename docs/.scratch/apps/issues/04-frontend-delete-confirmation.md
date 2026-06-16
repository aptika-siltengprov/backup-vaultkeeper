# Frontend — Delete confirmation dialog

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Wire up the delete action from the row actions dropdown through a reusable confirmation dialog.

**UI primitive:** Add shadcn/ui `AlertDialog` component to the UI library.

**ConfirmDialog component:** A shared, reusable component in the shared components directory — not tied to apps. It accepts:
- `open` / `onOpenChange` — controlled open state
- `title` — the dialog heading (e.g., "Delete App")
- `description` — the body text (e.g., "Are you sure you want to delete Gitea? This cannot be undone.")
- `confirmText` — label for the confirm button (default: "Confirm", destructive variant available)
- `cancelText` — label for the cancel button (default: "Cancel")
- `onConfirm` — callback when confirmed
- `onCancel` — callback when cancelled or dismissed

The confirm button uses the destructive variant (red styling) by default since this is primarily used for destructive actions.

**Wire delete:** In the apps page, clicking "Delete" from the row actions dropdown opens the ConfirmDialog with an appropriate title and description. On confirm, send `DELETE /api/apps/:id`. On success, close the dialog and call `router.invalidate()` to refresh the table.

## Acceptance criteria

- [x] shadcn/ui AlertDialog primitive is added to the UI library
- [x] Shared `ConfirmDialog` component exists and is reusable (accepts title, description, callbacks, button text)
- [x] Row actions "Delete" item opens the ConfirmDialog
- [x] Confirming sends DELETE request and refreshes the table
- [x] Cancelling or dismissing the dialog does nothing
- [x] ConfirmDialog tests cover rendering, confirm callback, cancel callback, and dismiss behavior

## Blocked by

- [03-frontend-create-edit-modal](./03-frontend-create-edit-modal.md)

Status: ready-for-agent

## What to build

Wire up the key revocation flow in the UI — clicking the revoke action on a key opens a confirmation dialog, and confirming calls the backend to revoke the key.

**Revoke action:**

On the App Detail page's keys table (issue 05), the actions column renders a "Revoke" button for active keys. Clicking it opens the existing `ConfirmDialog` component with:
- Title: "Revoke Key"
- Description: "Are you sure you want to revoke the key labeled '{label}'? The App using this key will no longer be able to authenticate."
- Confirm button: "Revoke"

**Behavior:**

On confirm: call `DELETE /api/apps/:appId/keys/:keyId`. On success: close the dialog, call `router.invalidate()` to refresh the keys table (the revoked key now shows "Revoked" status). On error: display the error in the confirmation dialog (using the existing `error` prop on `ConfirmDialog`).

**Frontend service:**

Create a service function (e.g., `revoke-app-key.ts`) following the existing pattern in `frontend/src/services/`. This function handles the `DELETE /api/apps/:appId/keys/:keyId` call.

**Tests:**

- Clicking revoke on an active key opens the confirmation dialog
- Confirmation dialog shows correct title and description with the key's label
- Confirming calls the API with the correct key ID
- On success: dialog closes, table refreshes, key shows "Revoked" status
- On error: error message displayed in dialog
- Revoked keys do not show a revoke button

## Acceptance criteria

- [ ] Revoke button rendered for active keys in the actions column
- [ ] Clicking revoke opens `ConfirmDialog` with correct messaging
- [ ] Confirming calls `DELETE /api/apps/:appId/keys/:keyId`
- [ ] On success: dialog closes and table refreshes
- [ ] Error handling displays errors in the dialog
- [ ] Revoked keys do not show a revoke action
- [ ] Frontend service function created for the API call
- [ ] All specified tests pass

## Blocked by

- [05-app-detail-page](./05-app-detail-page.md)

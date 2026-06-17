Status: ready-for-agent

## Parent

[App Keys PRD](../prd.md)

## What to build

Improve the key revocation flow on the frontend: add loading state to ConfirmDialog, extract duplicated revocation logic into a shared hook, fix the type cast hack, and add unit tests for the revoke-app-key service.

**ConfirmDialog loading state:**

Add a `loading` prop to the shared `ConfirmDialog` component. When true, the confirm button shows a spinner and is disabled, preventing duplicate DELETE requests from rapid double-clicks.

**Shared `useRevokeKey` hook:**

Extract the duplicated revocation state management (`revokeTarget`, `handleRevokeConfirm`, `handleRevokeDialogOpenChange`, error state, abort controller cleanup) from both `$appId.tsx` and `app-keys/index.tsx` into a shared hook at `frontend/src/hooks/use-revoke-key.ts`. Both route components consume the hook.

**Type fix:**

Replace the `as never` cast in `revoke-app-key.ts` with a proper `RevokeAppKeyResult` discriminated union type (e.g., `{ success: true, data: { message: string } } | { success: false, error: string }`).

**Missing tests:**

Add `frontend/src/services/revoke-app-key.test.ts` with unit tests covering: DELETE request with correct URL, success response mapping, error response handling, network failure, and AbortError handling.

## Acceptance criteria

- [ ] `ConfirmDialog` has a `loading` prop that disables confirm button and shows a spinner
- [ ] `useRevokeKey` hook extracted and used in both `$appId.tsx` and `app-keys/index.tsx`
- [ ] `revoke-app-key.ts` uses a proper `RevokeAppKeyResult` type (no `as never` cast)
- [ ] `revoke-app-key.test.ts` created with unit tests for all response paths
- [ ] All existing tests pass

## Blocked by

None - can start immediately

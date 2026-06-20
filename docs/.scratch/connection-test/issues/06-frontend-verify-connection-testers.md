# Frontend — Verify connection testers end-to-end

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Verify that the existing Test Connection UI (button, loading state, success/failure toasts) works correctly with all three real backend testers (Local, S3, SFTP). Update any frontend tests that were asserting against the old stub response shape.

The UI for Test Connection is already built — button in the row actions dropdown, loading spinner via `testingId` state, success toast with `result.message`, error toast with `result.error`. This slice verifies that the full stack works end-to-end after the backend changes.

### What to verify

- **Local target**: Click Test Connection on a target with path `/tmp` → success toast. Click on a target with path `/nonexistent` → error toast with `"Local: ..."` message.
- **S3 target** (with Docker Compose running): Click Test Connection on a target pointing at RustFS → success toast. Click with wrong endpoint → error toast.
- **SFTP target** (with Docker Compose running): Click Test Connection on a target pointing at Docker SFTP with password auth → success toast. Click with wrong password → error toast.

### Test updates

- Update any frontend tests that assert on the old stub response (`{success: true, message: 'Connection successful'}`) — replace with tests that verify the new discriminated union shape
- Verify the API client's `testConnection()` function correctly handles: 200 + success, 200 + failure, and 404

### No new UI

No new components, no new buttons, no new toast patterns. The UI is already complete — this is a verification and test-update slice.

## Acceptance criteria

- [ ] Local target Test Connection shows success/failure toasts correctly
- [ ] S3 target Test Connection works against Docker RustFS (manual verification documented)
- [ ] SFTP target Test Connection works against Docker SFTP with password auth (manual verification documented)
- [ ] Frontend tests updated — no references to old stub response shape
- [ ] API client `testConnection()` handles all three response cases (200+success, 200+failure, 404)

## Blocked by

- [02-local-tester-and-module-foundation](./02-local-tester-and-module-foundation.md)
- [04-frontend-sftp-password](./04-frontend-sftp-password.md)
- [05-backend-remote-testers](./05-backend-remote-testers.md)

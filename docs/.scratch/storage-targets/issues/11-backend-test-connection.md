# Backend — Test connection endpoint

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The test connection endpoint that returns a fake success response. After this slice, the API contract for connectivity testing is established.

**POST /api/storage-targets/:id/test:** Returns a fake success response. Requires `requireAuth`.
- Checks target exists and is not soft-deleted (404 otherwise)
- Returns:
  ```json
  {
    "success": true,
    "message": "Connection successful"
  }
  ```
- No actual connectivity check is performed (real checks added when backup ingest is built)

**Service:** `testStorageTargetConnection()` — verifies target exists, returns fake success.

**Tests:**
- POST returns fake success for existing target
- POST returns 404 for non-existent target
- POST returns 404 for soft-deleted target
- POST returns 401 for unauthenticated requests

## Acceptance criteria

- [ ] `POST /api/storage-targets/:id/test` returns fake success
- [ ] Returns 404 for non-existent or soft-deleted targets
- [ ] Returns 401 for unauthenticated requests
- [ ] Backend integration tests pass

## Blocked by

- [01-backend-list-storage-targets](./01-backend-list-storage-targets.md)

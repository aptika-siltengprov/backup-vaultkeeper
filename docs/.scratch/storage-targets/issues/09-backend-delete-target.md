# Backend — Delete target + soft-delete

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The delete endpoint with soft-delete behavior. After this slice, targets can be soft-deleted and their names become reusable.

**DELETE /api/storage-targets/:id:** Soft-deletes a target. Requires `requireAuth`.
- Sets `deleted_at` to current ISO timestamp
- Sets `status` to `inactive`
- **Secrets are preserved** in the DB (not cleared)
- Returns 204 No Content on success
- Returns 404 for non-existent or already-deleted targets

**Service:** `deleteStorageTarget()` — checks target exists and not already deleted, sets `deleted_at` + `status='inactive'`.

**Name reuse:** After soft-delete, the partial unique index (`WHERE deleted_at IS NULL`) allows a new target to reuse the deleted target's name.

**Tests:**
- DELETE soft-deletes target (deleted_at set, status=inactive)
- DELETE preserves secrets in DB
- DELETE returns 204
- DELETE returns 404 for non-existent target
- DELETE returns 404 for already-deleted target
- After delete, target excluded from GET list
- After delete, target name can be reused by a new target
- DELETE returns 401 for unauthenticated requests

## Acceptance criteria

- [ ] `DELETE /api/storage-targets/:id` soft-deletes target
- [ ] `deleted_at` and `status='inactive'` set
- [ ] Secrets preserved in DB
- [ ] Returns 204 on success, 404 for non-existent/already-deleted
- [ ] Deleted target excluded from list
- [ ] Name reusable after delete
- [ ] Returns 401 for unauthenticated requests
- [ ] Backend integration tests pass

## Blocked by

- [01-backend-list-storage-targets](./01-backend-list-storage-targets.md)

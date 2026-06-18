# Backend — Edit target + secret preservation

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The detail (GET by ID) and update (PUT) endpoints. After this slice, the operator can fetch a single target with masked secrets and update it while preserving unchanged secrets.

**GET /api/storage-targets/:id:** Returns a single non-deleted target. Secret fields are **masked** (not omitted — the operator needs to see that secrets exist, just not their values). Returns 404 for soft-deleted or non-existent targets.

**PUT /api/storage-targets/:id:** Updates a target. Requires `requireAuth`.
- All fields optional in the request body
- `type` **cannot be changed** — if provided and different from current, reject with error
- Secret fields: if **omitted or empty** → keep existing value in DB. If **provided** → overwrite.
- Name uniqueness enforced among non-deleted targets (excluding self)
- `updated_at` set to current timestamp on every update

**Service:**
- `getStorageTargetById()` — fetches row, applies secret masking, returns or throws 404
- `updateStorageTarget()` — validates type immutability, merges secrets (blank = keep), updates row

**Secret masking:** Reuse the masking function from slice 05. Applied to the detail response.

**Tests:**
- GET returns target with secrets masked
- GET returns 404 for soft-deleted target
- GET returns 404 for non-existent target
- PUT updates non-secret fields
- PUT preserves secrets when blank/omitted
- PUT overwrites secrets when new value provided
- PUT rejects type change
- PUT enforces name uniqueness (excluding self)
- PUT sets updated_at
- Both return 401 for unauthenticated requests

## Acceptance criteria

- [ ] `GET /api/storage-targets/:id` returns target with secrets masked
- [ ] Returns 404 for soft-deleted or non-existent targets
- [ ] `PUT /api/storage-targets/:id` updates fields correctly
- [ ] Blank/omitted secrets preserved in DB
- [ ] New secret values overwrite existing
- [ ] Type change rejected
- [ ] Name uniqueness enforced (excluding self)
- [ ] Both return 401 for unauthenticated requests
- [ ] Backend integration tests pass

## Blocked by

- [05-backend-create-s3-sftp-and-secret-masking](./05-backend-create-s3-sftp-and-secret-masking.md)

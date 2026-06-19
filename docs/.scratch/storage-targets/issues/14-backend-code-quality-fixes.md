# Backend — Code quality fixes

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Three small code quality improvements in the storage-targets service found during code review.

**1. Replace `SELECT *` with explicit column list in `updateStorageTarget`**

The update function currently uses `SELECT *` to fetch the current row, which pulls all columns — including plaintext secrets (`s3_secret_key`, `sftp_private_key`) — into memory. Only `id`, `name`, and `type` are actually read from the fetched row. Use an explicit column list to follow the principle of least data exposure.

**2. Fix orphaned JSDoc comment**

There are two stacked JSDoc blocks above `testStorageTargetConnection` (around line 242). The first block describes `updateStorageTarget`, but the actual `updateStorageTarget` function is defined ~30 lines below. Move the orphaned JSDoc to sit directly above the function it describes.

**3. Replace non-null assertions with explicit error handling**

`createStorageTarget` and `updateStorageTarget` both use `getStorageTargetById(id)!` after writing to the database. If the row is somehow not readable (race condition, database issue), this produces a silent `undefined` return instead of a clear error. Replace with an explicit check and error throw.

**Tests:**
- Existing tests cover all behavior — no new tests needed for these refactors
- Adjust any tests that assert on the exact error message if the non-null assertion replacement changes it

## Acceptance criteria

- [ ] `updateStorageTarget` uses explicit column list instead of `SELECT *`
- [ ] JSDoc for `updateStorageTarget` sits directly above the function
- [ ] Non-null assertions replaced with explicit error throws in `createStorageTarget` and `updateStorageTarget`
- [ ] All existing tests pass

## Blocked by

None — can start immediately

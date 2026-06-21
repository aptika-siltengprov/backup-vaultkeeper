Status: ready-for-agent

## What to build

The credential fetch endpoint `GET /api/storage-targets/:id/credentials` (App Key-authenticated) has two missing authorization checks that allow cross-app interference and credential leakage:

1. **No job ownership validation**: the endpoint accepts any `job_id` query parameter and transitions the referenced job from `triggered` to `in_progress` without verifying the job belongs to the requesting App (`req.appId`). A compromised App Key from App A could pass App B's `job_id` to prematurely transition B's job to `in_progress`.

2. **No job↔target relationship validation**: the endpoint returns unmasked Storage Target credentials for whatever `id` is in the URL path, without verifying the backup job actually references that Storage Target. An authenticated App could create a job targeting Storage Target A, then fetch credentials for Storage Target B by passing A's `job_id` with B's target ID in the URL.

This violates the security separation described in ADR-0008 (two-step credential flow), which states the credential fetch is "a separate, auditable API call" — it should only serve credentials the requesting App is authorized to receive.

**Fix**: in the credential fetch route handler, when a `job_id` is present:
- Verify `job.app_id === req.appId` — reject with 403 if the job belongs to a different App
- Verify `job.storage_target_id === Number(req.params.id)` — reject with 400 if the job references a different Storage Target
- If `job_id` is absent, return credentials normally (App Key auth alone is sufficient for non-triggered credential access, maintaining backward compatibility with any existing App behavior)

Add route-level tests covering:
- App Key from App A cannot transition App B's job (403)
- Credential fetch for target B with job_id referencing target A is rejected (400)
- Credential fetch with matching job and target works correctly (happy path)
- Credential fetch without job_id still returns credentials (backward compatible)

## Acceptance criteria

- [ ] `GET /api/storage-targets/:id/credentials` validates `job.app_id === req.appId` when `job_id` is provided, returning 403 on mismatch
- [ ] `GET /api/storage-targets/:id/credentials` validates `job.storage_target_id` matches the URL target ID when `job_id` is provided, returning 400 on mismatch
- [ ] Credential fetch without `job_id` continues to work with App Key auth alone
- [ ] Route-level tests cover all four scenarios above
- [ ] Existing credential fetch tests still pass

## Blocked by

None - can start immediately

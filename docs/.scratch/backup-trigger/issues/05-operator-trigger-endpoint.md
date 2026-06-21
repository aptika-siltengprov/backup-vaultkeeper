Status: ready-for-agent

## What to build

The operator-facing trigger endpoint — the core action of the backup trigger workflow. When an operator clicks "Trigger Backup" on the dashboard, this endpoint orchestrates the outbound webhook to the App, handling concurrency, token decryption, and error states.

### Endpoint: `POST /api/backup-jobs/trigger`

Authenticated via session (`requireAuth`). Request body:
- `app_id` (required, integer) — the App to trigger
- `storage_target_id` (optional, integer) — override the App's default target. If omitted, the App's `default_storage_target_id` is used.

**Trigger flow**:

1. **Validate inputs**: App exists and is not soft-deleted. Storage Target exists, is not soft-deleted, and is active. If no `storage_target_id` provided and App has no default, return 400.

2. **Concurrency guard**: call `hasActiveJob(appId)`. If true, return 409 with a message like "A backup is already in progress for this App."

3. **Get Trigger Token**: call `getDecryptedTriggerToken(appId)` to get the plain token. If the App has no trigger token (null), return 400 with "App has no trigger token configured."

4. **Create backup_jobs record**: insert with `status: 'triggered'`, `triggered_by: 'manual'`, `triggered_at: now`, `callback_url` constructed from the server's base URL + `/api/backup-jobs/<job_id>/result`.

5. **Send webhook** (outbound HTTP): POST to `<app.url>/api/backup/trigger` with:
   - Header: `Authorization: Bearer <decrypted_trigger_token>`
   - Body: `{ "job_id": "<bk_xxx>", "callback_url": "<url>" }`

6. **Handle response**:
   - App returns 200 → return 201 with the created job to the operator
   - App returns non-200 → update job to `status: 'rejected'`, `error_message` from App response. Return 502 to the operator with the error.
   - App unreachable (network error, DNS failure, timeout) → update job to `status: 'rejected'`, `error_message: "App unreachable: <error>"`. Return 502 to the operator.

### trigger-sender module

A new module that wraps the outbound HTTP call. This is the first outbound HTTP client in the codebase — use Node's built-in `fetch` (available in Node 18+). The module should:
- Accept the App URL, trigger token, job_id, and callback_url
- Send the POST request with a reasonable timeout (e.g., 10 seconds)
- Return a result object: `{ success: boolean, status?: number, error?: string }`
- Be injectable/replaceable in tests (either via function parameter or module mock)

### Backend schema (ADR-0006)

Zod validation schema (snake_case) for the trigger request body.

### Route-level tests (Supertest + buildApp)

Following the pattern in `apps-routes.test.ts`:
- Auth guard: returns 401 without session
- Happy path: creates job, sends webhook (mocked trigger-sender returns success), returns 201
- Concurrency: returns 409 when active job exists
- No default target: returns 400 when App has no default and no override provided
- Invalid Storage Target: returns 400 for deleted/inactive targets
- No trigger token: returns 400 when App has no token configured
- App rejection: trigger-sender returns non-200, job set to `rejected`, returns 502
- App unreachable: trigger-sender throws network error, job set to `rejected`, returns 502

## Acceptance criteria

- [ ] `POST /api/backup-jobs/trigger` requires session authentication
- [ ] Validates App exists, Storage Target exists and is active
- [ ] Uses App's default Storage Target when no override is provided
- [ ] Rejects with 400 when no Storage Target is available (no default, no override)
- [ ] Rejects with 400 when App has no trigger token configured
- [ ] Rejects with 409 when an active backup job exists for the App
- [ ] Creates a `backup_jobs` record with `status: 'triggered'` and correct fields
- [ ] Sends POST to `<app-url>/api/backup/trigger` with job_id, callback_url, and trigger token
- [ ] On App rejection: updates job to `rejected` with error_message, returns 502
- [ ] On App unreachable: updates job to `rejected` with error_message, returns 502
- [ ] `trigger-sender` module wraps the outbound HTTP call and is testable via mocking
- [ ] Request timeout is set on the outbound call (e.g., 10 seconds)
- [ ] Route-level tests cover all above behaviors with mocked trigger-sender

## Blocked by

- `02-trigger-token-generation`
- `04-app-facing-backup-api`

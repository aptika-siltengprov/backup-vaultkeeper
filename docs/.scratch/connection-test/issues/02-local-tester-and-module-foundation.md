# Local connection tester + module foundation + frontend response contract

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The foundational slice for connection testing. Establishes the backend connection-testers module, fixes `wrap()` for async, implements the Local tester, changes the response contract, and updates the frontend API client to handle the new response shape.

End-to-end after this slice: an operator creates a Local target pointing at `/tmp`, clicks Test Connection, sees `"Connected to local path '/tmp'"`. Points at `/nonexistent` → sees `"Local: path '/nonexistent' does not exist"` as an error toast.

### Backend: `wrap()` fix

Updated to handle both sync and async route handlers. The type accepts handlers returning `void | Promise<void>`. If the handler returns a Promise, rejections are caught and forwarded to `next()`. All 22 existing sync call sites remain unaffected — no changes to existing routes.

### Backend: Connection-testers module

New directory following the deep module pattern (ADR-0001 — each SDK is the sole import of one module):

- `index.ts` — exports a `testConnection(target)` dispatcher that reads the target type and calls the right tester
- `local-tester.ts` — sole importer of `node:fs/promises`. Uses `fs.access(path, W_OK)` with a 5-second timeout. Returns success with the path name or a human-readable error prefixed with `"Local: "`
- Placeholders for `s3-tester.ts` and `sftp-tester.ts` (implemented in a later slice)

### Backend: Response contract change

`testStorageTargetConnection()` becomes `async`. Fetches the full row (unmasked secrets — testers need raw credentials), dispatches to the appropriate tester, returns the result. Return type becomes a discriminated union:

```ts
type TestResult =
  | { success: true; message: string }
  | { success: false; error: string }
```

Route handler becomes `async`. Always HTTP 200 for found targets. HTTP 404 reserved for target-not-found (unchanged).

### Frontend: API client update

The `testConnection()` function in the storage targets API client is updated to read `data.success` from the 200 response body instead of assuming all 200s are success. On `success: false`, reads `data.error` (not `data.message`). The listing page handler already correctly processes both cases — no UI changes needed.

### Tests

**Backend:**
- `wrap()`: async handler rejection forwarded to `next()`, existing sync behavior preserved
- Local tester unit: success for writable path (`/tmp`), error for non-existent path
- Service: dispatches to correct tester by type, 404 for missing/deleted targets
- Route integration: 200 + success for valid local target, 200 + failure for non-existent path, 404 for missing target

**Frontend:**
- API client returns `{success: false, error}` when backend returns 200 with `success: false`
- API client returns `{success: true, message}` when backend returns 200 with `success: true`
- API client still returns `{success: false, error}` when backend returns 404

## Acceptance criteria

- [ ] `wrap()` handles both sync and async handlers; all 22 existing call sites unaffected
- [ ] `connection-testers/` module exists with `local-tester.ts` and `index.ts` dispatcher
- [ ] `testStorageTargetConnection()` is async, fetches raw (unmasked) row, dispatches to tester
- [ ] Route returns discriminated union: `{success: true, message}` or `{success: false, error}`
- [ ] Local tester uses 5-second timeout, errors prefixed with `"Local: "`
- [ ] Frontend API client reads `data.success` from 200 responses to discriminate success/failure
- [ ] All existing tests pass; new tests replace old stub tests

## Blocked by

None - can start immediately

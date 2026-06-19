# Frontend — Refactor modal into sub-components

Status: implemented

## Parent

[PRD](../prd.md)

## What to build

The storage target modal (`storage-target-modal.tsx`) is a single 876-line file containing the entire form with all three type-specific field groups. Each field block (Field → FieldLabel → FieldContent → Input/Textarea/Select → FieldError) is ~30 lines of nearly-identical boilerplate, repeated for 15+ fields across Local, S3, and SFTP types.

**Refactoring goals:**

1. **Extract type-specific field groups** into sub-components:
   - `LocalFields` — renders the path field
   - `S3Fields` — renders endpoint, region, bucket, access key, secret key, path
   - `SftpFields` — renders host, port, username, private key (textarea), path

2. **Consider a reusable field wrapper** to reduce the repeated Field/FieldLabel/FieldContent/FieldError/ServerFieldError boilerplate. Each field block currently repeats the same `data-invalid` logic, `getFieldErrors` call, and server error mapping. A single wrapper component could encapsulate this pattern.

3. **No behavior changes** — this is a pure structural refactor. All existing tests should pass without modification.

**Constraints:**
- Sub-components live in the same `-components/` directory (collocated with the route)
- The form state management (TanStack Form `useForm`) stays in the parent `StorageTargetForm` — sub-components receive the Field component
- Server error state (`serverError`, `serverFieldErrors`) and the `clearServerError` callback are passed down as props

**Tests:**
- All existing route tests must pass unchanged — this is a refactor, not a behavior change
- No new tests needed unless the refactor introduces new testable units

## Acceptance criteria

- [x] `storage-target-modal.tsx` broken into smaller sub-components (LocalFields, S3Fields, SftpFields)
- [x] Repeated field boilerplate reduced via a shared wrapper — `FieldWrapper` + `mergeErrors` helper
- [x] File size significantly reduced: 876 → 333 lines (target: under 400)
- [x] No behavior changes — all 209 existing tests pass without modification (+18 new tests for FieldWrapper)
- [x] Sub-components collocated in `-components/` directory

## Files created/modified

All in `frontend/src/routes/_auth/storage-targets/-components/`:

| File | Action | Lines |
|------|--------|-------|
| `field-wrapper.tsx` | **Create** | 40 — FieldWrapper component + mergeErrors/getFieldErrors helpers |
| `field-wrapper.test.tsx` | **Create** | 143 — 18 tests for helpers + component |
| `local-fields.tsx` | **Create** | 40 — Local type path field |
| `s3-fields.tsx` | **Create** | 195 — S3 type fields (endpoint, region, bucket, access key, secret key, path) |
| `sftp-fields.tsx` | **Create** | 166 — SFTP type fields (host, port, username, private key, path) |
| `storage-target-form-schema.ts` | **Create** | 130 — Zod schema extracted from modal |
| `sub-component-types.ts` | **Create** | 44 — Shared type aliases |
| `storage-target-modal.tsx` | **Modify** | 876 → 333 — uses FieldWrapper + sub-components |
| `columns.tsx` | Unchanged | 139 |

## Blocked by

None — can start immediately

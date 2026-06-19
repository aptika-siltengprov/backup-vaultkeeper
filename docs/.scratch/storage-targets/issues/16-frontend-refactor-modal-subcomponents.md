# Frontend — Refactor modal into sub-components

Status: ready-for-agent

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
- The form state management (TanStack Form `useForm`) stays in the parent `StorageTargetForm` — sub-components receive the form instance or field render props
- Server error state (`serverError`, `serverFieldErrors`) and the `clearServerError` callback are passed down as props

**Tests:**
- All existing route tests must pass unchanged — this is a refactor, not a behavior change
- No new tests needed unless the refactor introduces new testable units

## Acceptance criteria

- [ ] `storage-target-modal.tsx` broken into smaller sub-components (LocalFields, S3Fields, SftpFields)
- [ ] Repeated field boilerplate reduced via a shared wrapper or pattern
- [ ] File size significantly reduced (target: under 400 lines for the main file)
- [ ] No behavior changes — all existing tests pass without modification
- [ ] Sub-components collocated in `-components/` directory

## Blocked by

None — can start immediately

# Frontend — Column sorting and service layer fixes

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Three small frontend improvements found during code review.

**1. Enable sorting on Type and Status columns**

PRD User Story #15 says the operator wants to sort by name, type, and status. Currently only Name is sortable — Type and Status columns have `enableSorting: false`. Remove that flag from both columns. The TanStack Table `accessorKey` already points to the string values (`"s3"`, `"local"`, `"sftp"` / `"active"`, `"inactive"`), so alphabetic sorting will work out of the box. Add or update tests to verify sort behavior on these columns.

**2. Replace `payload: any` with a proper type**

In `create-storage-target.ts`, the payload object is typed as `any`. Define a proper interface (or use `Record<string, unknown>`) so TypeScript catches payload shape errors.

**3. Extract duplicated keyMap to a shared constant**

The snake_case → camelCase `keyMap` used for mapping server field errors is copy-pasted in both `create-storage-target.ts` and `update-storage-target.ts`. Extract it to a shared location (e.g., `services/types.ts` or a new `services/utils.ts`). Both services import from the shared constant.

**4. Remove `type` from the update payload**

In `update-storage-target.ts`, `type` is always included in the payload. Since the type selector is disabled in edit mode (type is immutable), sending it is unnecessary. Remove it from the update payload. The backend gracefully handles an omitted `type` field (`if (body.type && body.type !== current.type)` — the check is skipped when `type` is undefined).

**Tests:**
- Add tests for sorting by Type and Status columns
- Existing service tests should still pass after the type removal and keyMap extraction

## Acceptance criteria

- [ ] Type and Status columns are sortable
- [ ] `payload: any` replaced with a proper type in create service
- [ ] Duplicated keyMap extracted to a shared constant
- [ ] `type` removed from the update payload
- [ ] All existing tests pass
- [ ] New tests for Type/Status column sorting

## Blocked by

None — can start immediately

# Frontend — Edit target modal

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Wire the edit flow into the existing modal. After this slice, the operator can click "Edit" on a row, see the modal pre-filled with masked secrets, change fields, and save.

**Edit mode in modal:** Extend the modal from slices 04/06 to support edit mode:
- Pre-filled with target data fetched via `GET /api/storage-targets/:id`
- Type selector **disabled** (type is immutable)
- Secret fields show masked values as **placeholders** (e.g., `"****XYZ"`)
- Secret input fields are empty by default — blank submission = keep current (backend handles this)
- Typing a new value in a secret field = overwrite on save

**Frontend service:** `update-storage-target.ts` calling `PUT /api/storage-targets/:id`. Also `fetch-storage-target.ts` (detail) calling `GET /api/storage-targets/:id`.

**Wire to list page:** "Edit" row action opens modal in edit mode, pre-filled with target data.

**Data refresh:** On successful update, `router.invalidate()` refreshes the table, modal closes.

**Tests:**
- "Edit" row action opens modal pre-filled with target data
- Type selector is disabled in edit mode
- Secret fields show masked placeholders
- Secret fields are empty (placeholder shows masked value)
- Submitting with blank secrets preserves existing values
- Submitting with new secret values sends them
- Successful update closes modal and refreshes table
- Error state on failed update

## Acceptance criteria

- [ ] "Edit" row action opens modal in edit mode
- [ ] Modal pre-filled with target data
- [ ] Type selector disabled in edit mode
- [ ] Secret fields show masked placeholders, empty inputs
- [ ] Blank secrets = keep current, new values = overwrite
- [ ] Successful update closes modal, refreshes table
- [ ] Frontend service functions created (update, fetch detail)
- [ ] All specified tests pass

## Blocked by

- [06-frontend-create-s3-sftp-conditional-fields](./06-frontend-create-s3-sftp-conditional-fields.md)
- [07-backend-edit-target](./07-backend-edit-target.md)

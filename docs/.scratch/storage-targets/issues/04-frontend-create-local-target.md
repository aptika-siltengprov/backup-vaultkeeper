# Frontend — Create local storage target

Status: implemented

## Parent

[PRD](../prd.md)

## What to build

The create modal, initially showing only local target fields. After this slice, the operator can click "Add Target", fill in a local target, and see it appear in the table.

**Modal component:** Create the storage target modal in `-components/`. Uses shadcn/ui Dialog. For this slice, only local fields are shown (type selector and S3/SFTP fields added in slice 06).

**Fields (local only for now):**
- Name (text input, required, 1–100 chars)
- Description (textarea, optional, max 500 chars)
- Status (toggle or select: Active / Inactive, default Active)
- Path (text input, required — the `local_path` field)

**Form:** TanStack Form with Zod adapter. Validates required fields on submit.

**Frontend service:** `create-storage-target.ts` calling `POST /api/storage-targets`.

**Wire to list page:** "Add Target" button opens modal in create mode. On success, `router.invalidate()` refreshes the table, modal closes.

**Tests:**
- "Add Target" opens modal
- Modal shows name, description, status, path fields
- Submit with valid data creates target, closes modal, refreshes table
- Submit with missing required fields shows validation errors
- Submit with duplicate name shows error
- Error state on failed submission

## Acceptance criteria

- [x] "Add Target" button opens create modal
- [x] Modal renders name, description, status, path fields
- [x] Form validates required fields
- [x] Successful create closes modal and refreshes table
- [x] Frontend service function created
- [x] All specified tests pass

## Blocked by

- [02-frontend-list-page-and-sidebar](./02-frontend-list-page-and-sidebar.md)
- [03-backend-create-local-target](./03-backend-create-local-target.md)

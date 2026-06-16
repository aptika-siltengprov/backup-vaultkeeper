# Frontend — Create and edit apps via modal form

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The create and edit flow for apps, using a shared modal form. This is the core interaction slice — it introduces TanStack Form, the Dialog primitive, and the modal component that subsequent slices extend.

**New dependencies:** Install `@tanstack/react-form`, `@tanstack/zod-adapter`, and `zod`.

**UI primitives:** Add shadcn/ui `Dialog` and `Badge` components to the UI library (via `npx shadcn@latest add` or manual implementation following the existing CVA + cn pattern).

**Zod schema:** Define a shared Zod schema for App validation — name (string, 1–100 chars, trimmed), URL (string, valid URL), description (string, optional, max 500 chars), status (enum: `active` | `inactive`). This schema is used by TanStack Form on the client via the Zod adapter.

**Modal component:** A single modal component that handles both create and edit modes. It accepts a `mode` prop (`'create' | 'edit'`) and optional `app` data (for pre-filling in edit mode). The modal contains:
- Name: text input (required)
- URL: text input (required)
- Description: textarea (optional)
- Status: select dropdown (active/inactive, default active)

The modal title changes based on mode: "Add App" or "Edit App".

**Page header:** Add a "New App" button in the page header next to the heading. Clicking it opens the modal in create mode.

**Row actions:** Add a dropdown menu to each table row with "Edit" and "Delete" items. "Edit" opens the modal in edit mode with the row's data pre-filled. (Delete will be wired in a later slice — for now the item exists but shows a placeholder or is disabled.)

**Form submission:** On submit, POST to `/api/apps` (create) or PUT to `/api/apps/:id` (edit) with JSON body. On success, close the modal and call `router.invalidate()` to refresh the table data. On server error (e.g., duplicate name), display the error message in the form.

**Client validation:** TanStack Form validates fields using the Zod schema before submission. Show inline error messages for invalid fields.

## Acceptance criteria

- [ ] `@tanstack/react-form`, `@tanstack/zod-adapter`, and `zod` are installed
- [ ] shadcn/ui Dialog and Badge primitives are added to the UI library
- [ ] "New App" button in page header opens the modal in create mode
- [ ] Row actions dropdown has Edit item that opens modal in edit mode with pre-filled data
- [ ] Form validates name (required, 1–100 chars), URL (required, valid format), description (optional, max 500), status (required, active/inactive)
- [ ] Submit creates an app via POST and refreshes the table
- [ ] Submit updates an app via PUT and refreshes the table
- [ ] Duplicate name error from server is displayed in the form
- [ ] Modal closes on successful create or edit
- [ ] `router.invalidate()` is called after successful mutation to refresh table data
- [ ] Frontend tests cover modal open/close, form validation, and submission

## Blocked by

- [02-frontend-app-list-page](./02-frontend-app-list-page.md)

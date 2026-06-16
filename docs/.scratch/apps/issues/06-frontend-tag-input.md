# Frontend — Tag input and display

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Add tag management to the create/edit modal and display tags in the table.

**TagInput component:** A shared, reusable component in the shared components directory. It accepts:
- `value` — array of string tags (controlled)
- `onChange` — callback with updated array
- `suggestionsUrl` — optional URL to fetch global tag suggestions from (e.g., `/api/apps/tags`)

Behavior:
- Type a tag and press Enter to add it as a chip
- Click the X on a chip to remove it
- When `suggestionsUrl` is provided, fetch suggestions on mount and show matching suggestions as the user types (filter to tags not already selected)
- Enforce validation: each tag 1–30 chars, no empty tags, no duplicates within the same app

**Tags in modal form:** Add a TagInput field to the existing modal form, below the other fields. It connects to the form's tags field via TanStack Form. Pass `/api/apps/tags` as the suggestions URL.

**Tags in table:** Add a "Tags" column to the DataTable that displays each tag as a Badge. Non-sortable. Tags are already included in the app data from the list API (joined).

**Search includes tags:** Add `'tags'` to the DataTable's `searchableColumns` so that searching also matches against tag names.

## Acceptance criteria

- [ ] Shared `TagInput` component exists and is reusable
- [ ] TagInput adds a tag on Enter key press
- [ ] TagInput removes a tag on chip X click
- [ ] TagInput fetches and displays suggestions from the provided URL
- [ ] TagInput filters out already-selected tags from suggestions
- [ ] TagInput rejects empty tags and tags over 30 chars
- [ ] TagInput prevents duplicate tags within the same input
- [ ] Tags field is present in the create/edit modal form
- [ ] Tags are submitted as part of create and update requests
- [ ] Tags column in the DataTable displays tags as badges
- [ ] DataTable search matches against tag names
- [ ] TagInput tests cover add, remove, suggestions, and validation behavior

## Blocked by

- [03-frontend-create-edit-modal](./03-frontend-create-edit-modal.md)

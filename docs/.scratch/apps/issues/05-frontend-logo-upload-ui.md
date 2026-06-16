# Frontend — Logo upload UI

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Add file upload capability to the create/edit modal form and display logos properly in the table.

**File input in modal:** Add a file input field to the existing modal form for the logo. Accept only image types (png, jpg, webp, svg). Show a preview thumbnail of the selected file. In edit mode, show the current logo (or identicon fallback) with an option to replace it.

**Multipart submission:** Change the form submission from JSON to `multipart/form-data` when a logo file is present. The non-file fields (name, url, description, status) are sent as regular form fields alongside the file. This works with the backend's existing multipart endpoints.

**Client-side file validation:** Before submission, validate the file on the client: reject non-image types, reject files over 500 KB. Show inline validation errors using TanStack Form's validation.

**Logo in table:** The logo thumbnail column (already rendering in the list page) continues to show the uploaded image when `logoPath` is present, or the DiceBear identicon fallback (`https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed={appName}`) when it is null.

**Logo preview in form:** In the modal form, show a small preview of the current/selected logo next to the file input. When no logo is selected and no existing logo, show the identicon fallback using the current name field value as the seed (updates live as the user types the name).

## Acceptance criteria

- [ ] File input in modal accepts only image types (png, jpg, webp, svg)
- [ ] Client-side validation rejects files over 500 KB with a clear error message
- [ ] Create submits as multipart/form-data when a logo file is selected
- [ ] Update submits as multipart/form-data when a new logo file is selected
- [ ] In edit mode, current logo (or identicon) is displayed with option to replace
- [ ] Logo preview updates in the form based on selected file or current name
- [ ] Table continues to render logo thumbnails with identicon fallback
- [ ] Frontend tests cover file validation and multipart submission

## Blocked by

- [03-frontend-create-edit-modal](./03-frontend-create-edit-modal.md)

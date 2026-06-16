# Apps Feature

Status: ready-for-agent

## Problem Statement

The operator runs multiple self-hosted services (open-source and custom-built) and has no central place to register and track them. Before building the backup monitoring feature — where each app reports backup events, logs, and files to this system — there needs to be a registry of known apps. Without this registry, the system has no way to identify which app is reporting or to display backup status per-app.

## Solution

A full CRUD management page for **Apps** — registered self-hosted services that will eventually report their backup activity to this monitoring system. The operator can add, view, edit, and delete apps through a data table interface. Each app has identifying information (name, URL, logo, description), a status toggle, and free-form tags for organization. Logos are uploaded as files with an automatic DiceBear identicon fallback when no logo is provided. This registry is the foundation on which the future backup monitoring feature will be built.

## User Stories

1. As an operator, I want to see all my registered apps in a single table, so that I have an overview of everything I'm tracking
2. As an operator, I want to register a new app by providing its name, URL, and description, so that the system knows about it
3. As an operator, I want to upload a logo image when registering an app, so that it's visually identifiable at a glance in the list
4. As an operator, I want an auto-generated identicon to appear when I don't upload a logo, so that every app still has a visual identifier based on its name
5. As an operator, I want to edit an existing app's details, so that I can correct mistakes or update information when things change
6. As an operator, I want to delete an app, so that I can remove services I no longer run or track
7. As an operator, I want a confirmation dialog before deleting an app, so that I don't accidentally remove a registration
8. As an operator, I want to toggle an app's status between active and inactive, so that I can temporarily disable monitoring without losing the app's configuration
9. As an operator, I want to add tags to an app, so that I can organize and categorize my services
10. As an operator, I want to see tag suggestions from other apps when typing a tag, so that I use consistent labels across my apps
11. As an operator, I want to remove tags from an app, so that I can correct mislabels
12. As an operator, I want to search the apps list by name, description, or tags, so that I can quickly find a specific app
13. As an operator, I want to sort the apps table by columns like name and status, so that I can scan the data in a useful order
14. As an operator, I want the table to paginate when I have many apps, so that the interface stays responsive
15. As an operator, I want to see a loading skeleton while the apps list is fetching, so that I know the page is working
16. As an operator, I want to see an empty state when no apps are registered, so that I understand there's nothing to display yet
17. As an operator, I want to see an error state when the apps list fails to load, so that I know something went wrong
18. As an operator, I want the app form to validate my inputs before submission, so that I catch errors early (required fields, valid URL format, file size limits)
19. As an operator, I want to see a clear error message if I try to create an app with a name that already exists, so that I know to pick a unique name
20. As an operator, I want the logo upload to reject files larger than 500 KB, so that storage stays reasonable for icon-sized images
21. As an operator, I want the logo upload to accept only image files (PNG, JPG, WebP, SVG), so that I can't accidentally upload non-image files
22. As an operator, I want the table to refresh automatically after I create, edit, or delete an app, so that I always see the current state
23. As an operator, I want the "New App" button to be prominently placed in the page header, so that adding an app is the obvious first action
24. As an operator, I want row actions (Edit, Delete) accessible from a dropdown menu on each row, so that I can manage individual apps without leaving the list
25. As an operator, I want the same form to work for both creating and editing an app, so that the experience is consistent and I don't need to learn two interfaces
26. As an operator, I want the edit form to be pre-filled with the app's current data, so that I only need to change what's different
27. As an operator, I want the confirmation dialog to be reusable across the application, so that delete confirmations (and similar destructive actions) feel consistent everywhere

## Implementation Decisions

### Domain Model: App

An App is a registered self-hosted service that reports its backup activity to this monitoring system. Each app has its own identity and can push backup events, logs, and files via API. All apps are either open-source (modifiable) or custom-built, self-hosted by the operator.

This term will be added to `CONTEXT.md`.

### App Fields

| Field | Type | Required | Constraints |
|---|---|---|---|
| Name | `string` | Yes | 1–100 chars, trimmed, unique across all apps |
| URL | `string` | Yes | Valid URL format (localhost and private IPs allowed) |
| Description | `string` | No | Max 500 chars |
| Status | `enum` | Yes | `active` or `inactive`, default `active` |
| Tags | `string[]` | No | Each tag 1–30 chars |
| Logo | file upload | No | Images only (png/jpg/webp/svg), max 500 KB |

When no logo is uploaded, the frontend renders a DiceBear identicon using the app name as the seed: `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed={appName}`.

### Database Schema

Three new tables using a relational join pattern for tags:

- **`apps`** — stores app records with fields: id (primary key), name (unique), url, description, status, logo_path (nullable, relative path to uploaded file), created_at, updated_at
- **`tags`** — stores unique tag names: id (primary key), name (unique)
- **`app_tags`** — join table: app_id (FK → apps), tag_id (FK → tags), composite primary key

The join table approach enables efficient global tag queries (`SELECT name FROM tags`) for the tag input's suggestion list, and proper referential integrity.

### File Storage

Logo files are stored on the local filesystem under an `uploads/logos/` directory within the backend. This directory is gitignored. Express serves it via static middleware at `/uploads/`. File paths stored in the database are relative (e.g., `logos/gitea-abc123.png`). A random suffix in the filename prevents collisions.

### API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/apps` | List all apps (with tags joined) |
| `POST` | `/api/apps` | Create app (accepts `multipart/form-data` for logo file) |
| `GET` | `/api/apps/:id` | Get single app by ID (for edit modal pre-fill) |
| `PUT` | `/api/apps/:id` | Update app (accepts `multipart/form-data`, may include new logo) |
| `DELETE` | `/api/apps/:id` | Delete app, remove logo file from disk, clean up join table rows |
| `GET` | `/api/apps/tags` | List all distinct tag names (for tag input suggestions) |

All endpoints require authentication (existing `requireAuth` middleware).

Create and update endpoints accept `multipart/form-data` to handle the logo file upload alongside the other form fields.

On update with a new logo, the old logo file is deleted from disk. On delete, the logo file and all `app_tags` rows are cleaned up.

### Backend Architecture

Follows the existing layered pattern: routes → controllers → services.

- A new router registers all six endpoints with `requireAuth` middleware
- The controller handles HTTP concerns (parsing multipart requests, reading file from `req.file`, sending responses)
- The service handles business logic (Zod validation, DB queries, tag management, file system operations)
- A multer (or equivalent) middleware handles multipart parsing with file type and size validation

The tags endpoint is nested under `/api/apps/tags` since these tags belong specifically to apps.

### Frontend Architecture

**List page** follows the existing datatable skill pattern: TanStack Router file-based route with deferred data loading (`loader` returns a promise, `<Await>` handles Suspense), `DataTable` component with search/sort/pagination, loading skeleton, empty state, and error state. Column definitions are collocated in a `-components/` directory.

**Form modal** uses TanStack Form with the Zod adapter for validation. A single modal component handles both create and edit modes (pre-filled with existing data for edit). The modal renders inside a shadcn/ui `Dialog` primitive (needs to be added to the UI component library). On successful mutation, `router.invalidate()` re-runs the route loader to refresh the table.

**Delete confirmation** uses a shared, reusable `ConfirmDialog` component built on shadcn/ui's `AlertDialog` primitive. This component is designed to be used across the application for any destructive action.

**Tag input** is a shared, reusable `TagInput` component that renders tag chips (add on Enter, remove on click) and fetches global tag suggestions from `GET /api/apps/tags`.

**Row actions** are exposed via a dropdown menu on each table row with "Edit" and "Delete" options.

### New Shared Components

Two new reusable shared components are introduced:

1. **ConfirmDialog** — A generic confirmation dialog accepting title, description, confirm button text, and callbacks. Built on `AlertDialog` primitives. Lives in shared components, not tied to apps.

2. **TagInput** — A tag chips input accepting a value (array of strings), onChange callback, and optional suggestions URL. Handles keyboard input (Enter to add), click to remove, and displays fetched suggestions. Lives in shared components.

### New UI Primitives Needed

The following shadcn/ui primitives need to be added (not currently in the project):

- **Dialog** — for the create/edit form modal
- **AlertDialog** — for the ConfirmDialog component
- **Badge** — for displaying tags in the table and tag chips in the input

### Sidebar Navigation

The existing "Apps" sidebar item currently points to `#`. It will be updated to point to `/apps`.

### Data Refresh After Mutations

After successful create, update, or delete operations, the frontend calls `router.invalidate()` from TanStack Router to re-run the route loader, which fetches fresh data from the server. The table updates with the new data. The modal closes on success.

### Validation Strategy

A single Zod schema defines validation rules for the App entity. This schema is shared between client (TanStack Form Zod adapter) and server (Express request validation). Name uniqueness is enforced server-side only (requires DB query). File validation (type, size) is handled by the multipart middleware on the server and by the form on the client.

### New Dependencies

- `@tanstack/react-form` — form state management
- `@tanstack/zod-adapter` — Zod integration for TanStack Form
- `zod` — schema validation (shared client/server)
- `multer` — multipart form data parsing for file uploads (or equivalent Express-compatible library)

### CRUD Behavior

- **Create**: Opens empty modal, submits via `POST`, closes on success, table refreshes
- **Read**: Route loader fetches all apps, renders in DataTable
- **Update**: Opens modal pre-filled with app data, submits via `PUT`, closes on success, table refreshes
- **Delete**: Opens ConfirmDialog, confirms via `DELETE`, dialog closes on success, table refreshes

Delete is a **hard delete** — the row is removed from the database entirely. Since the backup feature doesn't exist yet, there is no dependent data to orphan. Soft delete can be added when backup records are introduced.

## Testing Decisions

### What Makes a Good Test

Tests should verify external behavior — what the user sees and what the API returns — not internal implementation details. Route tests verify rendered output and user interactions. API tests verify HTTP status codes, response shapes, and database side effects. Service tests verify business logic through function inputs and outputs.

### Backend Route Integration Tests

**Seam:** Supertest against the full Express app with the real test SQLite database, authenticated via session cookies. This is the highest backend seam and catches schema issues, middleware ordering, auth guards, and file handling all at once.

**Prior art:** `routes/users-routes.test.ts`

**Coverage:** Full CRUD lifecycle (create → list → get by ID → update → delete), multipart file upload for logos, file validation (wrong type rejected, oversized rejected), name uniqueness enforcement (duplicate name returns error), unauthenticated requests rejected (401/403), delete cascades (logo file removed from disk, join table cleaned), tags endpoint returns distinct tags across all apps.

### Backend Service Unit Tests

**Seam:** Pure function testing with mocked database and filesystem dependencies.

**Prior art:** `services/auth-service.test.ts`

**Coverage:** Tag creation for new tags, tag cleanup when tags removed from an app, logo file path generation, cascading cleanup logic on delete.

### Frontend Route Tests

**Seam:** Full route rendering with mocked fetch, router setup, and auth session mock. Tests the page end-to-end from the user's perspective.

**Prior art:** `routes/_auth/users/-index.test.tsx` (documented in the datatable skill's EXAMPLES.md)

**Coverage:** Loading skeleton renders while fetching, empty state when no apps exist, error state on fetch failure, DataTable renders with logo thumbnails, status badges, and tag badges, search filters by name/description/tags, pagination works, "New App" button opens modal, edit action opens pre-filled modal, delete action shows confirmation dialog.

### Shared Component Tests

**Seam:** Isolated component tests for the two new reusable components.

**Prior art:** No direct prior art for component-level tests, but follows standard `@testing-library/react` patterns used in the route tests.

**ConfirmDialog coverage:** Renders title and description, calls `onConfirm` when confirm button clicked, calls `onCancel` when cancel button clicked or dialog dismissed.

**TagInput coverage:** Displays existing tags as removable chips, adds a new tag on Enter key, removes a tag on chip click, fetches and displays suggestions, enforces tag validation rules (empty tag rejected, too-long tag rejected).

## Out of Scope

- **API key generation and authentication for apps** — Each app will eventually need credentials to push backup events. This is deferred to the backup ingestion feature.
- **Backup monitoring** — The entire backup events, logs, and file management feature. This PRD only covers the app registry.
- **Soft delete** — Hard delete is used for now. Soft delete will be added when backup records create dependent data.
- **Tag categories or hierarchy** — Tags are flat free-form labels. No nesting or grouping beyond the labels themselves.
- **File upload for logos beyond local filesystem** — No S3, CDN, or external storage.
- **Bulk operations** — No bulk create, edit, or delete. One app at a time.
- **Import/export** — No CSV/JSON import or export of apps.
- **App detail page** — No dedicated page for viewing a single app's details. Everything happens through the table and modal.
- **Logo image editing/cropping** — Upload the image as-is.
- **Optimistic updates** — The table re-fetches from the server after mutations rather than updating optimistically.

## Further Notes

- The `uploads/` directory must be included in any backup or migration of this system, alongside the SQLite database. This becomes especially relevant when the backup monitoring feature is built.
- The sidebar navigation currently has an "Api Keys" item pointing to `/about` — this is unrelated to this feature but worth noting as another placeholder.
- The `AGENTS.md` tech stack table references "React Router 7" but the project actually uses TanStack Router with file-based routing. This is a documentation inconsistency unrelated to this feature.
- When building the backup feature later, the App entity will gain an API key/secret field and the backup ingestion endpoints will authenticate incoming requests against it.

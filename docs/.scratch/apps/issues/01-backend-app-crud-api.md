# Backend — App CRUD API, file uploads, and tag endpoints

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

The complete backend for the Apps feature. This is the foundation slice — all frontend slices depend on these endpoints being working and tested.

**Database schema:** Create three tables — `apps` (id, name unique, url, description, status default 'active', logo_path nullable, created_at, updated_at), `tags` (id, name unique), `app_tags` (app_id FK, tag_id FK, composite PK).

**API endpoints:** Six authenticated endpoints following the existing routes → controllers → services pattern:

| Method | Path | Behavior |
|---|---|---|
| `GET` | `/api/apps` | List all apps with their tags joined |
| `POST` | `/api/apps` | Create an app (multipart/form-data for optional logo file) |
| `GET` | `/api/apps/:id` | Get single app by ID with tags |
| `PUT` | `/api/apps/:id` | Update an app (multipart/form-data, may include new logo) |
| `DELETE` | `/api/apps/:id` | Hard delete app, remove logo file from disk, clean up app_tags rows |
| `GET` | `/api/apps/tags` | List all distinct tag names across all apps |

**File upload:** Add multer (or equivalent) for multipart parsing. Store uploaded logos under `uploads/logos/` with a random suffix to prevent filename collisions. Add Express static middleware to serve `uploads/` at `/uploads/`. The `uploads/` directory must be gitignored. On create, save the file and store the relative path in `logo_path`. On update with a new logo, delete the old file from disk first. On delete, remove the logo file.

**Validation:** Use Zod schemas on the server side. Name: required, 1–100 chars, trimmed, unique (check DB before insert/update). URL: required, valid URL format (localhost and private IPs allowed). Description: optional, max 500 chars. Status: required, one of `active` or `inactive`. Tags: optional array of strings, each 1–30 chars. Logo file: optional, images only (png/jpg/webp/svg), max 500 KB.

**Tag management:** When creating or updating an app, sync its tags — create any new tag names that don't exist in the `tags` table, update the `app_tags` join rows to match the submitted tag list, and leave orphan tags in the `tags` table (they may be used by other apps).

**Auth:** All endpoints require the existing `requireAuth` middleware.

## Acceptance criteria

- [ ] `apps`, `tags`, and `app_tags` tables are created in the database
- [ ] `GET /api/apps` returns all apps with tags, requires auth
- [ ] `POST /api/apps` creates an app with optional logo file, validates all fields, enforces name uniqueness
- [ ] `GET /api/apps/:id` returns a single app with tags
- [ ] `PUT /api/apps/:id` updates an app, replaces old logo file if new one provided
- [ ] `DELETE /api/apps/:id` hard deletes the app, removes logo file from disk, cleans up app_tags
- [ ] `GET /api/apps/tags` returns all distinct tag names
- [ ] `uploads/logos/` directory is gitignored
- [ ] Express serves `uploads/` at `/uploads/` via static middleware
- [ ] File upload rejects non-image types and files over 500 KB
- [ ] Name uniqueness is enforced — duplicate name returns a clear error
- [ ] All endpoints return 401/403 for unauthenticated requests
- [ ] Backend integration tests cover the full CRUD lifecycle including file upload and auth guard
- [ ] Backend service unit tests cover tag management and file cleanup logic

## Blocked by

None — can start immediately

Status: ready-for-agent

## What to build

Each App needs a default Storage Target assignment so the operator doesn't have to pick a target every time they trigger a backup. This slice adds the relationship at the data layer, API layer, and UI layer.

**Database change**: add a nullable `default_storage_target_id` (INTEGER FK → storage_targets) column to the `apps` table.

**Backend service changes** (`apps-service`):
- `createApp` and `updateApp` accept an optional `default_storage_target_id`
- Validate that the referenced Storage Target exists, is not soft-deleted, and has `status = 'active'`. Reject with a clear error if invalid.
- `getAppById` and `listApps` include the default Storage Target name and status in the response (via JOIN or separate query)

**Backend API changes** (`apps-routes`):
- Accept `default_storage_target_id` in POST `/api/apps` and PUT `/api/apps/:id` request bodies
- Return it in App responses (as `default_storage_target_id` plus `default_storage_target` object with name and status)

**Frontend changes**:
- Update the App types to include `defaultStorageTargetId` and `defaultStorageTarget` (with name and status)
- In the App edit form/modal, add a Storage Target dropdown listing all active, non-deleted targets
- In the `AppInfoSection` on the App detail page, display the default Storage Target with a status badge (same badge style as the Storage Targets page)
- Frontend Zod form schema includes optional `defaultStorageTargetId` validation
- Frontend API service sends `default_storage_target_id` in create/update payloads

**Service tests**: create/update with valid target ID, reject with invalid/deleted/inactive target ID, null is valid (no default assigned), response includes joined target info.

**Frontend tests**: dropdown renders with available targets, selected default shows correctly, status badge displays on detail page.

## Acceptance criteria

- [ ] `apps` table has a nullable `default_storage_target_id` FK column
- [ ] `createApp` and `updateApp` accept and validate `default_storage_target_id`
- [ ] Invalid Storage Target IDs (nonexistent, soft-deleted, inactive) are rejected with a clear error
- [ ] App API responses include the default Storage Target ID, name, and status
- [ ] App edit form includes a Storage Target dropdown with active targets
- [ ] `AppInfoSection` displays the default Storage Target name with a status badge
- [ ] Frontend types and API service handle the new field correctly
- [ ] Service-level and frontend tests cover the above behaviors

## Blocked by

- `01-backup-jobs-table-and-core-service`

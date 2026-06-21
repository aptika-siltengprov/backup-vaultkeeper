Status: ready-for-agent

## What to build

The trigger UI on the App detail page: a "Trigger Backup" button that opens a modal/dialog where the operator confirms the Storage Target and triggers the backup.

### Trigger button

Add a "Trigger Backup" button in a new **Backups** section on the App detail page, below the existing App Keys section. The button uses a relevant Remix icon (e.g., `RiPlayLine` or `RiUploadCloudLine`). The button is disabled when the App has no default Storage Target AND there are no active Storage Targets available (nothing to trigger to).

### Trigger modal/dialog

Use the existing dialog component pattern from the codebase (same as the create/edit App modal or the revoke key confirm dialog). The modal shows:

1. **App name and URL** — context for what is being triggered
2. **Storage Target selector** — a dropdown/select component:
   - Pre-selected to the App's default Storage Target (if one is set)
   - Lists all active, non-deleted Storage Targets
   - Each option shows the target name and a status badge (active/inactive)
   - If no default is set, no option is pre-selected (operator must pick one)
3. **Trigger button** — calls `POST /api/backup-jobs/trigger` with `app_id` and the selected `storage_target_id`
4. **Cancel button** — closes the modal without action

### Trigger API service

A new frontend service function `triggerBackup(appId, storageTargetId)` that calls the trigger endpoint and returns the result. Handle errors and return structured error messages.

### Trigger flow

1. Operator clicks "Trigger Backup" → modal opens
2. Operator sees the default target (or picks one from dropdown)
3. Operator clicks "Trigger" → loading state on the button
4. On success:
   - Modal closes
   - Success toast via Sonner: "Backup triggered for {app name}"
   - The backup history table refreshes (invalidate the loader or refetch)
5. On failure:
   - Error shown inline in the modal (not just a toast — the operator needs to see the specific error)
   - Common errors: "A backup is already in progress", "App has no trigger token configured", "App unreachable"

### Frontend Zod form schema (ADR-0006)

camelCase schema for the trigger form validation:
- `storageTargetId` — required integer

### Frontend tests

Following the pattern in `-$appId.test.tsx` and `create-key-dialog.test.tsx`:
- Trigger button renders on App detail page
- Modal opens on button click
- Default Storage Target is pre-selected with status badge
- Override dropdown lists all active targets
- Trigger button calls the API with correct payload
- Success: modal closes, toast shown
- Failure: error shown inline in modal
- Button is disabled when no Storage Targets are available

## Acceptance criteria

- [ ] "Trigger Backup" button renders in the Backups section on the App detail page
- [ ] Button is disabled when no active Storage Targets exist
- [ ] Modal opens on click with Storage Target dropdown
- [ ] Default Storage Target is pre-selected (with status badge) when set on the App
- [ ] Dropdown lists all active, non-deleted Storage Targets
- [ ] Trigger button calls `POST /api/backup-jobs/trigger` with correct payload
- [ ] On success: modal closes, success toast appears, page data refreshes
- [ ] On failure: error message shown inline in the modal
- [ ] Loading state shown on the trigger button during API call
- [ ] Frontend Zod schema validates the trigger form (camelCase per ADR-0006)
- [ ] Frontend `triggerBackup` API service function exists
- [ ] Component tests cover the above behaviors

## Blocked by

- `03-default-storage-target`
- `05-operator-trigger-endpoint`

Status: ready-for-agent

## What to build

The backup history DataTable on the App detail page — the operator's primary view into backup activity. This slice also includes the "Retry" row action for failed/rejected jobs and the frontend API service for listing backup jobs.

### Backup history section on App detail page

Add a **Backups** section on the App detail page (below App Keys, or alongside the trigger modal from issue 07). The section contains:

1. A section heading: "Backup History" (or "Backups")
2. The "Trigger Backup" button (from issue 07) is expected to live in this section
3. The DataTable with backup job records

### Backup history DataTable

Use the existing `DataTable` component (TanStack Table) with these column definitions:

| Column | Content |
|---|---|
| **Status** | Badge component with variant mapping: `triggered` → default/blue, `in_progress` → default/blue (with spinner or pulsing), `success` → success/green, `failed` → destructive/red, `rejected` → warning/yellow |
| **Trigger** | Badge: `Manual` (secondary variant) or `Self` (outline variant) |
| **Storage Target** | Plain text showing `storage_target_name` |
| **Triggered At** | Relative time (e.g., "3 min ago", "2 hours ago") using a utility or library. Full ISO datetime shown on hover via `title` attribute or tooltip. |
| **Duration** | Formatted from `duration_seconds`: seconds as "45s", minutes as "2m 12s". Blank/null when not yet completed. |
| **Size** | Formatted from `bytes_uploaded`: bytes as "512 B", KB as "1.2 KB", MB as "45.3 MB", GB as "1.2 GB". Blank/null when not yet completed. |
| **Error** | Truncated to ~50 characters with ellipsis. Full message shown on hover via `title` attribute or expandable cell. Blank for successful jobs. |

### Row action: Retry

For rows where status is `failed` or `rejected`, show a "Retry" action (using the existing ActionMenu pattern or a simple icon button). Clicking "Retry" triggers a new backup with the same `storage_target_id` — it calls `POST /api/backup-jobs/trigger` with the App ID and the original job's Storage Target ID. This creates a brand new backup_jobs record.

After a successful retry: show a toast and refresh the table.
After a failed retry: show an error toast with the error message.

### Data fetching

The App detail page route loader should fetch backup jobs alongside the existing App and keys data. Add a `backupJobsPromise` to the loader that calls `listBackupJobs(appId)`. The DataTable consumes this data via `<Await>`.

### Frontend API service

A new `listBackupJobs(appId)` function that calls `GET /api/backup-jobs?app_id=:id` and maps the response from snake_case to camelCase. Return type includes all fields plus `storageTargetName`.

### Frontend types

Add a `BackupJob` type (camelCase) matching the API response shape:
```
{
  id: string
  appId: number
  storageTargetId: number
  storageTargetName: string
  triggeredBy: 'manual' | 'self'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggeredAt: string
  startedAt: string | null
  completedAt: string | null
  bytesUploaded: number | null
  durationSeconds: number | null
  errorMessage: string | null
  createdAt: string
  updatedAt: string
}
```

### Empty state

When no backup jobs exist for the App, show the existing `EmptyState` component with a message like "No backup history yet."

### Frontend tests

Following the pattern in `-$appId.test.tsx`:
- Backup history section renders on App detail page
- DataTable renders correct columns with status badges and trigger type badges
- Duration and size are formatted correctly (including null/blank states)
- Error messages are truncated with full text on hover
- "Retry" action appears only on failed/rejected rows
- Retry calls the trigger API with the correct Storage Target ID
- Empty state shown when no jobs exist
- `listBackupJobs` service function maps response correctly

## Acceptance criteria

- [ ] Backup history section renders on the App detail page below App Keys
- [ ] DataTable shows all 7 columns with correct formatting and badge variants
- [ ] Status badges use appropriate variants for each status
- [ ] Trigger column shows `Manual` or `Self` badge
- [ ] Duration is formatted as human-readable (seconds/minutes), blank when null
- [ ] Size is formatted as human-readable (B/KB/MB/GB), blank when null
- [ ] Error messages are truncated with full text available on hover
- [ ] "Retry" row action appears on `failed` and `rejected` rows only
- [ ] Retry calls `POST /api/backup-jobs/trigger` with the original job's Storage Target ID
- [ ] Empty state shown when no backup jobs exist
- [ ] Route loader fetches backup jobs alongside App and keys data
- [ ] `listBackupJobs` frontend API service function exists and maps response correctly
- [ ] `BackupJob` frontend type is defined (camelCase)
- [ ] Component tests cover the above behaviors

## Blocked by

- `03-default-storage-target`
- `06-backup-history-list-api`

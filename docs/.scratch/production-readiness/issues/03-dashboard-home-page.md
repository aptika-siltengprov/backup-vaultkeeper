Status: ready-for-agent

## What to build

The home page (`_auth/index.tsx`) currently renders `<div>Home Page</div>` — a blank stub. This is the first thing operators see after login. Build a real dashboard that gives an at-a-glance view of the backup monitoring system. Also fix the sidebar user section which shows hardcoded fake data.

### Part A: Dashboard home page

Build a dashboard with the following sections (top to bottom):

**1. Summary cards row** — four cards showing key metrics:
- **Apps**: total count of active (non-deleted) Apps
- **Storage Targets**: total count of active Storage Targets
- **Backup Jobs (last 7 days)**: count grouped by status (success, failed, rejected, in_progress)
- **Active Jobs**: count of currently running jobs (status `triggered` or `in_progress`)

Each card links to the relevant detail page (e.g., Apps card → `/apps`).

**2. Recent backup jobs table** — the last 10 backup jobs across all Apps, showing:
- Job ID (truncated), App name, Storage Target name, Status (badge), Triggered by, Triggered at (relative time), Duration
- Each row links to the App detail page
- Empty state when no jobs exist yet

**3. Quick-trigger section** — list of Apps that have a default Storage Target configured, each with a "Trigger Backup" button. Uses the existing trigger backup flow (same service and dialog as the App detail page).

### Backend changes

Add a new `GET /api/dashboard` endpoint that returns all summary metrics and recent jobs in a single request (avoids multiple round-trips). Shape:

```
{
  apps_count: number,
  storage_targets_count: number,
  recent_jobs: BackupJobWithTarget[],   // last 10, across all apps
  jobs_by_status: { success: number, failed: number, rejected: number, in_progress: number },
  active_jobs_count: number
}
```

### Part B: Sidebar user fix

`app-sidebar.tsx` hardcodes `data.user = { name: 'shadcn', email: 'm@example.com' }`. Replace with the actual authenticated user's session data. Use Better Auth's `useSession()` hook to get the real `name`, `email`, and `image`. Use the DiceBear identicon (seeded by user email) as the avatar fallback — consistent with how App identicons work elsewhere.

### Frontend loading and empty states

- Dashboard loader fetches from the new `/api/dashboard` endpoint (deferred)
- Show `TableSkeleton` while loading
- Show `EmptyState` with a prompt to create the first App when no Apps exist
- `errorComponent` for fetch failures

### Tests

- Dashboard endpoint returns correct counts with mix of active/deleted Apps and targets
- Recent jobs sorted by `triggered_at DESC`, limited to 10
- Jobs-by-status counts are accurate (7-day window)
- Frontend: dashboard renders summary cards, recent jobs table, quick-trigger section
- Frontend: empty state shown when no Apps exist
- Frontend: sidebar shows real user name and email from session

## Acceptance criteria

- [ ] `GET /api/dashboard` returns summary metrics and recent jobs in one response
- [ ] Summary cards show correct counts for Apps, Storage Targets, and Backup Jobs
- [ ] Recent jobs table shows last 10 jobs across all Apps with status badges
- [ ] Quick-trigger section lists Apps with default Storage Targets and a trigger button
- [ ] Dashboard shows loading skeleton, empty state, and error state
- [ ] Sidebar displays the authenticated user's real name, email, and avatar
- [ ] Backend route tests cover dashboard endpoint
- [ ] Frontend tests cover dashboard rendering and sidebar user

## Blocked by

None - can start immediately

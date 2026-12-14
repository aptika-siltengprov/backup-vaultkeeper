# All Tasks

Status: ready-for-agent

## Problem Statement

Operators managing multiple active Projects currently have no single place to browse, search, and filter every active Task across their workspace. `My Focus` intentionally hides `Done` Tasks and Tasks outside its three focus buckets, per-Project Task tables require opening one Project at a time, and `/calendar` only displays Tasks that have a due date inside a schedule grid. Operators also lack a compact, full-month at-a-glance view of daily workload counts across the entire month without switching between weekly slices.

## Solution

Introduce a dedicated **All Tasks** page at `/tasks` (accessible from the sidebar's **Tasks** group) that pairs a continuous full-month day-count calendar strip with a cross-Project `DataTable` of all unarchived Tasks from active Projects (including `Done`). The month strip displays every day of the selected calendar month (`1` through `28`–`31`) in a single horizontal strip with each day's due-date Task count, updates its counts dynamically to reflect active filters, and lets the operator click any day to filter the table below. Existing `/calendar` and `My Focus` views remain unchanged.

## User Stories

1. As an operator, I want to navigate to **All Tasks** from the sidebar's **Tasks** group, so that I can open the cross-Project Task directory from anywhere in the workspace.
2. As an operator, I want **All Tasks** to list all unarchived Tasks from active Projects including `Done` Tasks by default, so that I have a complete view of active and completed work without having to toggle hidden states.
3. As an operator, I want archived Tasks and Tasks belonging to archived Projects to be excluded from **All Tasks**, so that archived work stays isolated in the Archived view.
4. As an operator, I want to see a full-month horizontal calendar strip at the top of **All Tasks** showing every day of the current calendar month (`1` to `28`/`29`/`30`/`31`), so that I can scan my entire month's workload at once without stepping week by week.
5. As an operator, I want each day cell in the month strip to display its weekday initial, day number, and the count of Tasks due on that day, so that I can immediately spot busy and quiet days.
6. As an operator, I want days with zero Tasks due to display a muted `0` and days with one or more Tasks due to display a prominent count badge, so that days with scheduled work stand out visually.
7. As an operator, I want past days that still have at least one non-`Done` Task due to show a subtle overdue accent, so that I can spot missed deadlines across the month at a glance.
8. As an operator, I want today's date to be visually highlighted in the month strip, so that I can orient myself within the month immediately.
9. As an operator, I want weekend days to be subtly tinted in the month strip, so that working days and weekends are easy to distinguish.
10. As an operator, I want Previous Month, Next Month, and Today controls on the month strip along with a clear Month/Year label, so that I can inspect past or upcoming months and jump back to the current month.
11. As an operator, I want the month strip to span the full width on desktop and scroll horizontally on narrow viewports, so that all days of the month remain legible and clickable on any screen size.
12. As an operator, I want to click a day cell in the month strip to filter the Task table to Tasks due on that day, so that I can focus on a specific day's workload.
13. As an operator, I want clicking the already-selected day cell (or clicking a Clear date control) to remove the day filter, so that I can quickly return to viewing all Tasks.
14. As an operator, I want the currently selected day cell to be clearly highlighted in the month strip, so that I always know when a day filter is active.
15. As an operator, I want the per-day counts in the month strip to update dynamically when I apply Project, Task Status, Task Priority, Task Type, Task Label, or search filters, so that the calendar strip always reflects the filtered subset of Tasks I am inspecting.
16. As an operator, I want selecting a specific day in the month strip NOT to zero out the counts on other days in the strip, so that I can still see workload on other days and click directly to another day.
17. As an operator, I want Tasks without a due date to remain visible in the Task table whenever no specific day is selected, so that undated work is never silently hidden.
18. As an operator, I want a Due date filter mode (`All`, `Selected day`, `No due date`) so that I can explicitly isolate Tasks that have no due date assigned.
19. As an operator, I want selecting `No due date` to clear any active day selection on the month strip (and clicking a day on the month strip to switch the Due date mode to `Selected day`), so that the two controls never contradict each other.
20. As an operator, I want to search Tasks by title or `KEY-number` Task ID across all active Projects, so that I can locate any Task quickly.
21. As an operator, I want to filter the Task table by Project, Task Status, Task Priority, Task Type, and Task Label, so that I can slice cross-Project work along any dimension.
22. As an operator, I want a Reset/Clear filters action when any filter is active, so that I can return to the full unfiltered directory in one click.
23. As an operator, I want the Task table to display columns for Key, Title, Project, Task Status, Task Priority, Task Type, Task Labels, Due date, and Subtasks completion ratio, so that I have full context for every Task across Projects.
24. As an operator, I want to sort the Task table by key columns (such as Due date, Priority, Status, Project, Title) and paginate through large result sets, so that the table stays manageable as my workspace grows.
25. As an operator, I want to click any Task row to open the Task detail slide-over sheet, so that I can inspect or edit the Task without leaving **All Tasks**.
26. As an operator, I want edits, archiving, or permanent deletion performed inside the Task detail sheet to immediately refresh both the Task table and the month strip's day counts, so that the page stays accurate after changes.
27. As an operator, I want to see a clear loading state while Tasks are being fetched, an error state with retry if loading fails, and a helpful empty state when no Tasks match the active filters, so that the page handles all data states gracefully.
28. As an operator, I want the existing `/calendar` page to remain untouched, so that I can still use the full schedule grid with Milestones and drag-and-drop rescheduling when needed.

## Implementation Decisions

- **Domain vocabulary**: Added canonical term **All Tasks** to `GLOSSARY.md`. All UI copy, API contracts, and code use glossary terms (`Project`, `Task`, `Task Status`, `Task Priority`, `Task Type`, `Task Label`, `Subtask`, `Archive`).
- **Backend API contract**: Add an authenticated `GET /api/tasks` endpoint in the Tasks module returning all unarchived Tasks belonging to active (`archived_at IS NULL`) Projects, including `Done` Tasks. Each item is hydrated with its parent Project summary, Task Labels, Milestone summary, and Subtask completion counts (reusing the existing cross-Project Task hydration shape).
- **Client-side filtering & aggregation**: Given personal-workspace scale and the requirement that per-day month-strip counts stay live-synced with all non-date filters (Project, Status, Priority, Type, Label, Search), fetch the active cross-Project Task list once on page load (and refresh on Task mutation) and derive both the filtered table rows and the month strip's per-day counts/overdue flags in memory.
- **Full-month calendar strip module**: Build a dedicated, pure month-strip helper and presentational component inside the Tasks frontend feature:
  - Generates the exact days of the displayed calendar month (`1`..`28`/`29`/`30`/`31`) — never chunked into week-only slices.
  - Computes per-day total count and whether the day has any overdue (past date + non-`Done`) Tasks from the pre-date-filtered Task list.
  - Uses a responsive horizontal strip: full-width equal-column grid on desktop, horizontal scroll on narrow viewports.
  - Supports Previous Month, Next Month, and Today navigation; clicking a day toggles the single-day filter.
- **All Tasks table & filters**: Build an **All Tasks** feature view reusing the shared `DataTable` primitive and existing Task badge/cell formatters, adding a **Project** column and Project filter alongside Status, Priority, Type, Label, Search, and Due date mode (`All` / `Selected day` / `No due date`).
- **Row interaction & header actions**: Clicking a Task row opens the existing `TaskDetailSheet` slide-over. No **+ New Task** action is placed in the page header.
- **Routing & sidebar**: Add a thin file-based route at `/tasks` under the authenticated layout and add an **All Tasks** link to the sidebar's **Tasks** group. Keep `/calendar` unchanged.

## Testing Decisions

- **Philosophy**: Test external user-visible behavior and HTTP contracts rather than internal component state or SQL implementation details.
- **Backend HTTP API seam**: Test `GET /api/tasks` through `buildApp()` + supertest against the real SQLite test database (prior art: existing `tasks-routes` and `calendar` route tests). Cover:
  - Authentication enforcement (401 when unauthenticated).
  - Returns unarchived Tasks from active Projects, including `Done` Tasks and Tasks with null `dueDate`.
  - Excludes archived Tasks and Tasks belonging to archived Projects.
  - Hydrates Project summary, Task Labels, Milestone summary, and Subtask counts.
- **Frontend page/route seam**: Test the `/tasks` route and **All Tasks** page via Vitest + Testing Library + jsdom, mocking only the API boundary (prior art: existing calendar, my-focus, and project table route tests). Cover:
  - Renders the full-month strip with the exact number of days for the displayed month (including 28/29/30/31-day months), Prev/Next/Today navigation, weekday initials, day numbers, and task counts.
  - Highlights today, tints weekends, shows muted `0` for empty days, prominent count for non-empty days, and overdue styling for past days with open Tasks.
  - Clicking a day filters the `DataTable` to that day; clicking again or clearing restores all Tasks.
  - Active filters (Project, Status, Priority, Type, Label, Search) update the month strip's day counts while keeping other days' counts visible when a day is selected.
  - Switching Due date mode to `No due date` filters to undated Tasks and clears any selected day.
  - Clicking a Task row opens `TaskDetailSheet`, and updates/deletions refresh the list and counts.
  - Verifies no **+ New Task** button is rendered in the header.
- **Pure month-strip helper seam**: Unit test pure month-day generation and per-day count/overdue aggregation functions (prior art: existing `calendar-grid` unit tests).

## Out of Scope

- Creating new Tasks from **All Tasks** (no **+ New Task** header action or quick-create dialog on this page).
- Drag-and-drop rescheduling on the month strip (remains on `/calendar`).
- Displaying Milestones on the month strip (remains on `/calendar`).
- Modifying or removing the existing `/calendar`, `My Focus`, or `Archived` pages.
- Bulk Task actions or multi-day range selection on the month strip.

## Further Notes

- If workspace Task volume grows to thousands of active Tasks in the future, `GET /api/tasks` can be extended with server-side filtering and a dedicated month-counts aggregate endpoint without changing the **All Tasks** UI contract.

Status: ready-for-agent

# Task Calendar View

## Problem Statement

As an Owner managing multiple Projects in MeeAtWork, I can see overdue and upcoming Tasks in a list on My Focus or manage Tasks within a single Project's board and table, but I have no chronological view of my workload across Projects. Without a calendar view, it is difficult to spot busy days or weeks, see how Task due dates align with Milestone target dates, or quickly rebalance due dates by moving Tasks across days.

## Solution

Add a dedicated cross-project **Calendar** page accessible from the **Tasks & Projects** section of the sidebar. The page renders a Monday-first Month or Week calendar grid showing non-archived Tasks with a `dueDate` and Milestones with a `targetDate` from active Projects. The Owner can filter by Project, toggle visibility of `Done` Tasks, inspect and edit any Task in-place via the existing detail sheet, reschedule Tasks by dragging them to another day, quick-create a Task on any day, and jump to a Project's Milestones from a Milestone banner.

## User Stories

1. As an Owner, I want a Calendar link under Tasks & Projects in the sidebar, so that I can open the cross-project calendar from anywhere in the workspace.
2. As an Owner, I want the Calendar page to default to the current month in a Monday-first (Mon–Sun) grid, so that I immediately see this month's schedule.
3. As an Owner, I want to switch between Month view and Week view, so that I can zoom out for monthly planning or focus on a single week's workload.
4. As an Owner, I want Previous, Next, and Today navigation controls in the calendar header, so that I can move across months or weeks and jump back to the current date in one click.
5. As an Owner, I want today's date cell to be visually highlighted, so that I can immediately orient myself on the grid.
6. As an Owner, I want to see all non-archived Tasks from active Projects whose `dueDate` falls within the visible date range, so that I have a unified cross-project schedule.
7. As an Owner, I want each Task pill on the calendar to display its Project emoji, Task Key, title, and priority/status cue, so that I can identify which Project and Task it belongs to at a glance.
8. As an Owner, I want Tasks from archived Projects or archived Tasks to be excluded from the calendar, so that completed or retired work does not clutter my active schedule.
9. As an Owner, I want `Done` Tasks to be hidden by default on the calendar, so that I can focus on remaining work.
10. As an Owner, I want a "Show completed" toggle in the calendar toolbar, so that I can reveal `Done` Tasks (visually muted/struck-through) when reviewing what was finished.
11. As an Owner, I want to filter the calendar by a specific Project (or "All projects"), so that I can isolate one Project's timeline when needed.
12. As an Owner, I want Milestones with a `targetDate` in the visible range to appear as distinct day markers/banners on their target day, so that I can see release or target deadlines alongside Task due dates.
13. As an Owner, I want clicking a Milestone banner to navigate to that Project's Milestones page, so that I can inspect or manage the Milestone directly.
14. As an Owner, I want Month view day cells to cap visible items and show a `+N more` indicator when a day has overflow, so that busy days do not distort the grid layout.
15. As an Owner, I want clicking `+N more` on a day cell to open a popover listing all Tasks and Milestones for that day, so that I can still access and interact with every item on busy days.
16. As an Owner, I want clicking a Task pill on the calendar to open the Task detail sheet in-place, so that I can view or edit its properties, subtasks, labels, or comments without losing my calendar position.
17. As an Owner, I want edits made in the Task detail sheet (including changing `dueDate`, `status`, `title`, or archiving/deleting) to immediately reflect on the calendar, so that the grid stays in sync.
18. As an Owner, I want to drag and drop a Task pill onto another day cell to reschedule its `dueDate`, so that I can rebalance my workload visually.
19. As an Owner, I want drag-and-drop rescheduling to update the UI optimistically and roll back with an error notification if the API request fails, so that the interaction feels responsive and safe.
20. As an Owner, I want an `+ Add` trigger on day cells that opens a quick-create dialog with that day's `dueDate` pre-filled and a Project picker, so that I can schedule new Tasks directly from the calendar.
21. As an Owner, I want empty states or loading/error feedback when fetching calendar data fails or when no items match, so that I always know the state of the view.

## Implementation Decisions

- **Backend Calendar Endpoint**:
  - Extend the tasks backend module with a dedicated calendar endpoint (`GET /api/tasks/calendar`) protected by `requireAuth`, accepting `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`), optional `projectId`, and optional `includeDone` query parameters.
  - Validate query parameters with Zod (matching dual-validation conventions); require valid `YYYY-MM-DD` date strings for `from` and `to` with `from <= to`.
  - Query non-archived Tasks (`archived_at IS NULL`) belonging to active Projects (`projects.archived_at IS NULL`) whose `due_date` is between `from` and `to` inclusive, excluding `status = 'done'` unless `includeDone=true`. Hydrate each Task with its Project summary, labels, Milestone summary, and subtask counts using the module's existing hydration helpers.
  - Query Milestones belonging to active Projects whose `target_date` is between `from` and `to` inclusive, returning them alongside the Project summary needed for display and navigation.
  - Response shape returns `{ tasks, milestones }`.
- **Frontend Feature Module & Route**:
  - Add a thin authenticated route adapter for `/calendar` with static breadcrumb/title metadata and a route loader that fetches initial calendar data for the current month grid.
  - Add a **Calendar** navigation item to the **Tasks & Projects** sidebar group alongside **My Focus** and **Archived**.
  - Build calendar UI, date-grid math, and state hooks inside the frontend tasks feature module, keeping pure date-grid calculation (Monday-first month matrix, 7-day week slice, `YYYY-MM-DD` formatting) separated from React components.
- **View Modes & Navigation**:
  - Support `month` and `week` view modes via a toolbar toggle, with `Previous`, `Today`, and `Next` buttons that shift the active anchor date and fetch the newly visible `[from, to]` range (including leading/trailing days visible in the Monday-first month grid).
  - Toolbar includes a Project selector (`All projects` + active Projects) and a `Show completed` toggle that re-queries or filters `Done` Tasks.
- **Day Cell Layout & Overflow**:
  - Month view renders a 7-column Monday-first grid; each day cell renders Milestone banners first, followed by Task pills up to a fixed visual cap (~3 items), with a `+N more` trigger that opens a popover listing all items for that day.
  - Week view renders 7 taller day columns for the active Monday–Sunday week, showing all scheduled Milestones and Tasks without tight truncation.
- **Interactions**:
  - **Task Detail**: Clicking a Task pill opens the existing `TaskDetailSheet` in-place; updates, archive, or delete callbacks refresh/mutate the calendar state.
  - **Drag-and-Drop Rescheduling**: Use `@dnd-kit/core` (already in the frontend dependencies) with draggable Task pills and droppable day cells. Dropping a Task on a new day calls the existing `updateTask` API with the target `dueDate`, applying an optimistic update and reverting with a toast on failure. Milestones are not draggable.
  - **Quick Create**: Clicking `+ Add` on a day cell opens a lightweight dialog pre-populated with that cell's `dueDate`, a Project select (defaulting to the active Project filter if one is selected), title, and optional priority/status, submitting via `createTask` and inserting the new Task into the calendar state.
  - **Milestone Navigation**: Clicking a Milestone banner navigates to that Project's milestones route.

## Testing Decisions

- **Testing Philosophy**: Tests verify external behavior at module boundaries (HTTP request/response against real SQLite for backend; rendered DOM, user interactions, and API boundary mocks for frontend) without asserting internal state or private helpers.
- **Testing Seams**:
  - **Backend HTTP + Domain Seam**: Test `GET /api/tasks/calendar` through the Express app (`supertest` against the in-memory/test SQLite database, matching existing tasks module tests) covering date-range filtering, active-project/non-archived filtering, `includeDone` behavior, `projectId` filtering, Milestone `targetDate` inclusion, and invalid query parameter rejection.
  - **Pure Calendar Grid Seam**: Unit-test the pure Monday-first month/week date-grid builder for edge cases (month boundaries, leap years, leading/trailing days).
  - **Frontend Route & Page Seam**: Test the `/calendar` route and page component using Testing Library + TanStack Router memory history (matching `-my-focus.test.tsx`), mocking the tasks/projects API module boundary to verify Month/Week switching, navigation, Project & Show-completed filters, `+N more` overflow popover, opening `TaskDetailSheet`, quick-create submission, and Milestone navigation.
- **Prior Art**:
  - Backend: tasks domain tests and route tests in the backend tasks module.
  - Frontend: `-my-focus.test.tsx` and `-archived.test.tsx` in the frontend routes directory.

## Out of Scope

- Time-of-day scheduling, hourly Day view, or multi-day start/end date spans (Tasks currently only have a single `dueDate` date string).
- Drag-and-drop rescheduling of Milestones.
- External calendar sync (iCal/ICS feeds, Google Calendar, CalDAV).
- An "Unscheduled / Undated Tasks" sidebar drawer for Tasks with `dueDate = null`.
- Recurring Tasks or automatic recurrence rules.

## Further Notes

- All domain terminology in code, UI copy, and tests should follow `GLOSSARY.md` (Owner, Project, Project State, Task, Task Key, Task Status, Task Priority, Milestone, Archive, My Focus).
- Keep new frontend components and backend handlers within the repository's soft file-size ceilings by splitting the calendar toolbar, grid/day cell, quick-create dialog, and pure date-grid helpers along clean responsibility seams.

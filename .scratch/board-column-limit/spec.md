# Board Column Limit

Status: ready-for-agent

## Problem Statement

When a Project accumulates dozens of Tasks in a single Task Status column (most commonly `Backlog` or `Done`), the Project Board renders every Task card at once. Columns grow extremely tall, forcing heavy vertical scrolling, obscuring other columns, and making the Board visually cluttered even though operators usually focus on the top priority items in each column.

## Solution

Add a client-side per-column display limit to the Project Board with an incremental **"Show more"** expansion control. Each of the five Board columns (`Backlog`, `To do`, `In progress`, `Testing`, `Done`) defaults to showing the top **10** Tasks while continuing to display the **total** Task count in its header. A compact **Per column** selector (`10` / `20` / `50` / `All`) above the Board lets operators adjust the cap and persists their preference in `localStorage`. Truncated columns offer a `Show N more (X remaining)` button (and `Show less` once expanded), `+ Add task` auto-expands a truncated column to reveal newly created cards, and drag-and-drop reordering preserves the exact positions of hidden cards at the bottom of the column.

## User Stories

1. As an operator, I want each column on the Project Board to display at most 10 Tasks by default, so that tall columns like `Backlog` or `Done` do not overwhelm the Board.
2. As an operator, I want each column header to continue displaying the **total** number of Tasks in that column even when truncated, so that I always know the true column size.
3. As an operator, I want a compact **Per column** selector above the Board offering `10`, `20`, `50`, and `All`, so that I can tune how dense or compact the Board feels for my workflow.
4. As an operator, I want my chosen **Per column** limit to be remembered in `localStorage` across reloads and across Projects (just like `Display Style` in `All Projects`), so that I do not have to re-select my preference every visit.
5. As an operator, I want a truncated column to display a footer button reading `Show N more (X remaining)` (where `N` is the smaller of the current page size and the remaining count), so that I can progressively reveal more cards without leaving the Board.
6. As an operator, I want clicking `Show N more` to expand only that specific column in place by another `N` cards, so that other columns stay compact.
7. As an operator, I want a subtle `Show less` button to appear once I have expanded a column past the configured per-column limit, so that I can collapse it back down after finding what I need.
8. As an operator, I want selecting `All` in the **Per column** selector to show every card in every column with no `Show more` or `Show less` buttons, so that I can view the entire Board unfiltered whenever needed.
9. As an operator, I want changing the **Per column** selector to reset any temporary per-column expansions to the newly selected limit, so that the Board immediately reflects my new setting.
10. As an operator, I want temporary `Show more` expansions to reset back to my saved **Per column** limit when I switch to another Project or reload the page, so that Projects always open cleanly.
11. As an operator, I want the `+ Add task` input to remain pinned at the bottom of each column below the `Show more` control, so that quick-adding a Task stays in a consistent, reachable position.
12. As an operator, I want creating a Task via `+ Add task` in a truncated column to automatically expand that column so the newly created card is immediately visible, so that I get instant visual confirmation of what I just created.
13. As an operator, I want drag-and-drop reordering within the visible cards of a truncated column to work smoothly without disturbing the order of hidden cards below the fold, so that capping a column never corrupts backlog ordering.
14. As an operator, I want dragging a card from another column into a truncated column to insert it at the dropped position while keeping all hidden cards intact at the bottom of the target column, so that cross-column moves remain reliable.
15. As an operator, I want the `Archive all Done` action in the `Done` column header to continue archiving all `Done` Tasks in the Project (including hidden ones beyond the visible cap), so that archiving behavior remains complete and predictable.
16. As an operator, I want the Board column limit to work cleanly on archived Projects (read-only columns still support `Per column` selection and `Show more` / `Show less` without drag-and-drop or `+ Add task`), so that reviewing large archived Projects is also comfortable.
17. As an operator, I want the Project Table view and Milestones view to be unaffected by the Board's per-column limit, so that table pagination and milestone views keep their own behavior.

## Implementation Decisions

- **Client-side only (no backend API changes)**: Keep `GET /api/projects/:projectId/tasks` and `POST /api/projects/:projectId/tasks/reorder` unchanged. `ProjectBoard` already receives the full active Task list for the Project (shared with `ProjectTable`) and persists full-column order on drag-and-drop.
- **Per-column limit preference**:
  - Supported values: `10`, `20`, `50`, and `all` (`'all'`), defaulting to `10`.
  - Persist the operator's choice in `localStorage` under a dedicated key (following the same safe read/write fallback pattern used by `Display Style` in `All Projects`, gracefully falling back to `10` if `localStorage` is unavailable or holds an invalid value).
  - Render a compact **Per column** control in a lightweight toolbar bar directly above the Board columns.
- **Per-column expansion state**:
  - Track temporary per-column visible counts in local component state keyed by `TaskStatus` (scoped to the current Project mount; reset when `projectId` or the selected per-column limit changes).
  - For a column with `total` tasks and effective visible limit `visibleCount`:
    - Render `columnTasks.slice(0, visibleCount)` inside the column's `SortableContext`.
    - Column header badge displays `columnTasks.length` (the total count).
    - When `limit !== 'all'` and `visibleCount < total`, compute `remaining = total - visibleCount` and `step = Math.min(limit, remaining)` and render `Show ${step} more (${remaining} remaining)`.
    - When `limit !== 'all'` and `visibleCount > limit`, also render a subtle `Show less` button resetting that column's visible count to `limit`.
- **Quick-add auto-expansion**:
  - When a Task is created via `ColumnQuickAdd` in a column whose total count exceeds its current `visibleCount`, expand that column's `visibleCount` to cover the new column length so the newly appended card is immediately visible.
- **Drag-and-drop integrity with truncated columns**:
  - `SortableContext` receives only the visible card IDs for that column, keeping DOM and drag targets fast.
  - On drag-over and drag-end, compute the updated column order against the **full** sorted column list (`getSortedColumn`), placing any dropped card among the visible slice while keeping all hidden cards in their exact relative order at the end of the column, and send the **complete** `taskIds` (and `sourceTaskIds`) array to `reorderTasks`.

## Testing Decisions

- **Philosophy**: Test external user-visible behavior and API payloads emitted on reorder/create rather than internal React state or helper internals.
- **Frontend Board seam**: Test through the Project Board component/route via Vitest + Testing Library + jsdom, mocking only the API boundary (prior art: existing project Board route tests). Cover:
  - Default cap of `10` cards per column when a column has > 10 Tasks, while the column header still displays the total count (e.g. `24`).
  - Footer button displays `Show 10 more (14 remaining)`, expands incrementally on click (`10` → `20` → `24`), and shows `Show less` once expanded past the cap to collapse back to `10`.
  - Switching the **Per column** selector (`10` / `20` / `50` / `All`) updates visible cards across columns, hides expansion controls on `All`, and persists/restores the choice via `localStorage`.
  - Temporary column expansions reset when switching to a different `projectId` or changing the **Per column** limit.
  - Creating a Task via `+ Add task` in a truncated column auto-expands that column so the newly created card is immediately rendered, while keeping `+ Add task` positioned below the `Show more` control.
  - Drag-and-drop reordering within or into a truncated column calls `reorderTasks` with the **full** column task ID list, preserving all hidden cards in their original order at the bottom.

## Out of Scope

- Server-side pagination or lazy-fetching per column on `GET /api/projects/:projectId/tasks`.
- Independent saved limits per column (e.g. different defaults for `Done` vs. `Backlog`) or per-Project server-stored Board preferences.
- Numbered page controls (`Page 1 of 4`) or virtualized fixed-height scroll containers inside columns.
- Board search or filtering controls (covered by Project Table and `All Tasks`).

## Further Notes

- If Projects ever grow to hold thousands of unarchived Tasks, this client-side per-column cap can be upgraded to server-side per-column cursor pagination without changing the operator-facing `Show more` interaction model.

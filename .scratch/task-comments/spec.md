# Task Comments

Status: ready-for-agent

## Problem Statement

Operators and automated AI agents working on a Task currently have only the Task's single mutable description and checklist of Subtasks to capture information. There is no chronological place to record progress updates, investigation findings, review notes, or agent execution summaries without repeatedly overwriting the Task description. Operators also cannot tell at a glance on the Board which Tasks have ongoing discussion or recent notes.

## Solution

Add **Task Comments** — chronological Markdown notes attached to a Task, authored either by a human User or programmatically via an Agent Key. Comments appear in an oldest-first thread below Subtasks in the Task detail view (both slide-over sheet and full page) with a compact Write/Preview Markdown composer, inline editing (marked with an `edited` indicator), and permanent deletion for human Users. Agent Keys can read and post comments (badged with `Agent` and the key's snapshotted label) while remaining blocked from editing or deleting comments. Board cards display a comment count badge next to the Subtask ratio whenever a Task has one or more comments.

## User Stories

1. As an operator, I want to add a Markdown **Task Comment** to a Task from its detail view, so that I can record progress notes, code snippets, and links without overwriting the Task description.
2. As an operator, I want a Write/Preview toggle in the comment composer, so that I can verify Markdown formatting (headings, lists, tables, fenced code blocks, links) before posting.
3. As an operator, I want Task Comments displayed below Subtasks in chronological order (oldest first) with the new-comment composer at the bottom, so that I can read the full history naturally and reply at the end.
4. As an operator, I want each Task Comment to show the author's display name (or email fallback) and timestamp, so that I know who wrote each note and when.
5. As an operator, I want to edit my own Task Comment inline using Markdown, so that I can fix typos or clarify details after posting.
6. As an operator, I want an edited Task Comment to display a subtle `edited` indicator, so that readers know the comment was modified after it was first posted.
7. As an operator, I want to permanently delete a Task Comment after confirmation, so that I can remove accidental or obsolete notes without losing other comments.
8. As an operator in `full` Auth Mode, I want only the comment's original author to be allowed to edit or delete it, so that other Users cannot alter my notes.
9. As the Owner in `password` Auth Mode, I want to be able to edit or delete any Task Comment (including those posted via my Agent Keys), so that I retain full moderation control in single-owner mode.
10. As an operator, I want to see a comment count badge on each Board card (next to the Subtask completion ratio) whenever a Task has at least one comment, so that I can spot Tasks with notes at a glance.
11. As an operator, I want Board cards with zero comments to omit the comment count badge, so that cards stay visually clean when no discussion exists.
12. As an AI agent authenticating with an **Agent Key**, I want to list comments on Tasks in my allowed active Projects, so that I can read prior context and operator instructions before acting.
13. As an AI agent authenticating with an **Agent Key**, I want to post a Markdown Task Comment to a Task in my allowed active Projects, so that I can leave structured progress updates, test results, or handoff summaries.
14. As an operator, I want comments posted via an Agent Key to display an `Agent` badge alongside the Agent Key's label, so that automated updates are immediately distinguishable from human notes.
15. As an operator, I want the `Agent` badge and Agent Key label on historical comments to remain intact even after that Agent Key is revoked or deleted, so that audit history never breaks or loses attribution.
16. As an operator, I want Agent Keys to be forbidden (`403`) from editing or deleting Task Comments, so that automated agents can only append notes and cannot tamper with or erase history.
17. As an operator, I want Agent Key access to Task Comments to enforce the same active-Project and `projectIds` allowlist restrictions as other Task endpoints, so that scoped keys cannot read or comment on unauthorized or archived Projects.
18. As an operator, I want comments on an **Archived** Task in an active Project to remain visible, so that historical context is preserved when reviewing archived work.
19. As an operator, I want comments on Tasks inside an **Archived** Project to remain readable in read-only mode while blocking creation, editing, and deletion, so that archived Projects stay immutable until restored.
20. As an operator, I want **Permanent Delete** of a Task (or its parent Project) to cascade-delete all of its Task Comments, so that no orphaned comments remain in the database.
21. As an operator, I want empty or whitespace-only comment submissions to be rejected with clear validation feedback, so that blank comments cannot clutter a Task thread.
22. As an operator, I want posting, editing, or deleting a Task Comment from the Task detail slide-over to update both the comment thread and the parent Board card's comment count without a full page reload, so that the workspace stays immediately consistent.
23. As an operator, I want Task Comments to work identically whether I open a Task in the slide-over detail sheet or on the full-page Task detail view, so that the experience is consistent across navigation modes.

## Implementation Decisions

- **Domain vocabulary**: Added canonical term **Task Comment** to `GLOSSARY.md` under Task & Project Management. Follows ADR-0012 (colocated SQLite schema, reversible Archive + cascade Permanent Delete) and ADR-0020 (dual-auth `requireTasksAuth` + per-Agent-Key scoping and rate limiting).
- **Database schema**: Add a `task_comments` table via an append-only migration in the backend DB initializer:
  - Columns: `id` (primary key), `task_id` (foreign key referencing `tasks(id)` with `ON DELETE CASCADE`), `author_user_id` (nullable text referencing Better Auth user ID, allowing graceful fallback if a user record is absent), `author_name` (snapshotted display name/email at creation or resolved via user join with fallback), `agent_key_id` (nullable integer referencing `agent_keys(id)` with `ON DELETE SET NULL`), `agent_key_label` (nullable text snapshotting the Agent Key's label at creation time so revocation/deletion preserves the badge), `body_markdown` (non-empty text), `created_at`, `updated_at`.
  - Index on `(task_id, created_at, id)` for chronological retrieval and fast per-Task count aggregation.
- **Backend module structure**: Extend the Tasks vertical domain module with dedicated comment schemas, store, and routes (mirroring how Subtasks are structured alongside Tasks).
  - Reuse the existing `requireTasksAuth` middleware for read/create endpoints and `forbidAgentKey` for `PATCH` and `DELETE` endpoints.
  - Ensure Agent Key path matching in Tasks auth middleware includes the new `/api/comments` prefix alongside `/api/tasks` and `/api/subtasks`.
  - Enforce archived-Project read-only guards on comment mutations (create, edit, delete) so archived Projects cannot be modified via API.
  - Enforce author ownership on `PATCH` and `DELETE` in `full` Auth Mode (403 if the authenticated User is not the comment's author), while allowing the Owner in `password` Auth Mode to edit/delete any comment.
- **API contracts**:
  - `GET /api/tasks/:taskId/comments`: Returns `TaskCommentRecord[]` ordered oldest-first (`created_at ASC, id ASC`). Enforces Agent Key Project access.
  - `POST /api/tasks/:taskId/comments`: Accepts `{ bodyMarkdown }` (trimmed, non-empty, bounded length matching existing Markdown payload limits). Records the authenticated User and, when authenticated via Agent Key, records `agentKeyId` and snapshots `agentKeyLabel`. Returns `201` with `TaskCommentRecord`.
  - `PATCH /api/comments/:commentId`: Forbidden for Agent Keys (`403`). Accepts `{ bodyMarkdown }` (trimmed, non-empty), updates `body_markdown` and `updated_at`, returns `200` with updated `TaskCommentRecord`.
  - `DELETE /api/comments/:commentId`: Forbidden for Agent Keys (`403`). Permanently deletes the comment and returns `204`.
  - Hydration updates:
    - Include `commentCount: number` on `TaskRecord` (aggregated in batch queries for Project Tasks, All Tasks, Archived Tasks, My Focus, and single Task lookup — no N+1 queries).
    - Include `comments: TaskCommentRecord[]` on `TaskDetailRecord` returned by `GET /api/tasks/:taskIdOrKey` (matching `subtasks`).
- **Frontend feature structure**:
  - Extend the Tasks frontend feature with comment types, API client functions (list, create, update, delete), and a cohesive `TaskComments` section component rendered below `TaskSubtasks` in `TaskDetailView`.
  - Reuse the existing `react-markdown` + `remark-gfm` Markdown rendering conventions (extracting a shared Markdown preview renderer if helpful to avoid duplication with the existing Markdown editor).
  - Support inline editing per comment, an `edited` label when `updatedAt !== createdAt`, a confirmation dialog before permanent deletion, and an `Agent` badge displaying `agentKeyLabel` when present.
  - Render a compact comment count badge (comment icon + count) on `TaskBoardCard` next to the Subtask ratio whenever `task.commentCount > 0`.

## Testing Decisions

- **Philosophy**: Test external HTTP contracts and user-visible UI behavior rather than internal SQL structure or component state.
- **Backend HTTP API seam**: Test through `buildApp()` + `supertest` against the real SQLite test database (prior art: existing subtasks/archive and Agent Keys route test suites). Cover:
  - Unauthenticated requests rejected (`401`).
  - Creating, listing (oldest-first), editing (updates `updatedAt`), and deleting comments via human session, plus validation of empty/oversized bodies.
  - `commentCount` accuracy on Task listings and `comments` hydration on `GET /api/tasks/:taskIdOrKey`.
  - `full` Auth Mode author-only enforcement on `PATCH`/`DELETE` (`403` for another User) vs. `password` mode Owner access.
  - Agent Key permissions: allowed to `GET` and `POST` within allowed active Projects; `agentKeyLabel` snapshotted and preserved after key revocation/deletion; `403` on `PATCH`/`DELETE`; `403` on disallowed or archived Projects.
  - Lifecycle: comments survive Task Archive, mutations blocked on archived Projects, cascade-deleted on Task Permanent Delete.
- **Frontend UI seam**: Test via Vitest + Testing Library + jsdom, mocking only the API boundary (prior art: existing Task detail and Board route tests). Cover:
  - Rendering chronological comments with author, timestamp, Markdown formatting, `edited` indicator, and `Agent` badge.
  - Posting a new comment (including Write/Preview toggle), editing an existing comment, and confirming deletion.
  - Read-only mode when the Project is archived (composer and edit/delete controls hidden).
  - `TaskBoardCard` showing the comment count badge when `commentCount > 0` and omitting it when `0`.

## Out of Scope

- Nested/threaded replies to individual comments (flat chronological thread only).
- Emoji reactions, `@mentions`, or outbound notifications/webhooks for comments.
- File or image attachments on comments.
- System-generated activity log entries (e.g. automatic status-change or priority-change audit events).
- Server-side comment pagination or full-text search across comments.

## Further Notes

- If comment volume per Task grows significantly in the future, `GET /api/tasks/:taskId/comments` can add cursor pagination without changing the core `TaskCommentRecord` shape.
- Keep `CLIENT.md` or Agent Key API docs updated if external agent integration docs enumerate Tasks endpoints.

# Project Hub: One Unified UI for Tasks, Backup, and Uptime

Status: ready-for-agent

Decisions: ADR-0014 (unified Project), ADR-0015 (Project Hub composition module). Vocabulary: `GLOSSARY.md` (Project Hub, All Projects, Display Style, Project Card, Pinned Project).

## Problem Statement

The backend already has one shared **Project** (ADR-0014), but the UI still has three separate project experiences: Tasks at `/projects/$projectId`, Backup at `/backups/projects/$projectId`, Uptime at `/uptime/projects/$projectId`, each with its own list page, header, and actions. The sidebar lists projects in three places. An operator must jump between three UIs to see one Project's state.

## Solution

A **Project Hub**: one sidebar **Projects** group, one **All Projects** view, one tabbed Project detail page. Nothing from the three existing detail pages is removed.

## Decisions

### Routing
- `/projects` = All Projects. `/projects/$projectId` = unified detail. `/projects/$projectId/tasks/$taskKey` unchanged.
- `/backups/projects` and `/uptime/projects` redirect to `/projects`. `/backups/projects/:id` redirects to `/projects/:id?tab=backups`; `/uptime/projects/:id` to `?tab=uptime`.
- Legacy search params map: `?tab=board|table|milestones` -> `?tab=tasks&view=...`; `?tab=overview` -> Overview; `?task=` keeps working.

### Sidebar
- New **Projects** group: `All Projects`, **Pinned** sub-list (ordered by pin time, no cap, no health dot, no drag in v1), `+ New project` in the group header.
- Removed: flat project list under "Tasks & Projects"; `Projects` links in Backups and Uptime groups.
- Kept: Backup Keys, Storage Targets, Manage User, Uptime Overview/Monitors/Incidents, My Focus, Calendar, Archived.

### Pinned Project
- Server-side per User: `project_pins(user_id, project_id, position, created_at)`; `position` reserved for future drag-reorder.
- Archive hides the pin; unarchive restores it. Permanent Delete cascades.

### All Projects
- Display Styles: **Wide Card** (default) and **Table**. Choice persisted in `localStorage`.
- Controls: search (name/Key/Tag), Tag filter, sort (Name, Recently updated, Health worst-first). Default: Pinned first, then Name. Archived stay on `/archived`.
- **Project Card** = header (Logo/Identicon, name, Key, Tags, description, pin toggle) + three strips:
  - Tasks: active, overdue, in-progress counts, next open Milestone.
  - Backup: last Backup Job status/time, next Backup Schedule run, Default Storage Target.
  - Uptime: aggregate health (Critical Monitors only), Monitors up/total, open Incidents.
  - Unconfigured domain: muted "Not configured" + setup shortcut; strip never omitted.
- Table columns: Project, Tags, Tasks, Backup, Uptime, Pin, Actions.
- Click card/row -> detail Overview. Click a strip/cell -> that tab. "⋯": Pin, Edit, Archive, Delete, quick Trigger Backup (when configured).

### Project detail (tabs `Overview · Tasks · Backups · Uptime`)
| Tab | Contents (1:1 with today) |
|---|---|
| Overview | Markdown Overview note (editable), three domain summary tiles |
| Tasks | Board / Table / Milestones sub-views, task sheet |
| Backups | Jobs (Trigger Backup card, jobs table, detail dialog, verification) default; Keys (Create Key, Trigger Token generate/regenerate/reveal, keys table, Revoke); Configure Backup dialog |
| Uptime | Service cards with monitor tables, Service modal |

- Sub-view via `?tab=tasks&view=board|table|milestones`, `?tab=backups&view=jobs|keys`.
- Header: Logo, name, Key, Tags, webhook URL, aggregate health badge, Pin toggle, "⋯" (Edit, Archive/Restore, Delete). One primary button per tab: Tasks "New task", Backups "Trigger Backup" (+ "Configure Backup"), Uptime "Add Service". Archived Project: banner, primary actions disabled (ADR-0014 read-only).
- Project creation dialog unchanged; Backup/Uptime configured later.

### Architecture
- `apps/backend/src/modules/project-hub/` and `apps/frontend/src/features/project-hub/`; imports other domains via public `index.ts` only; nothing imports the hub.
- Backend: `GET /project-hub/summaries`, pin endpoints. Each domain exports a summary function from its barrel.
- Reused domain components are exported through feature barrels, not copied.

## Out of Scope
Drag-reorder pins, Grid display style, health dot in sidebar, Settings tab, dashboard (`/`) changes.

## Issues
01 backend hub, 02 sidebar + All Projects, 03 detail page, 04 redirects + legacy cleanup.

# 06: Frontend — Uptime Domain Migration to Shared `Project` & `$projectId` Routing

**What to build:** Migrate the Frontend Uptime Monitoring views and routes from standalone Uptime projects and slug routing (`/uptime/projects/$projectSlug`) to the shared **Project** model and numeric ID routing (`/uptime/projects/$projectId`), integrating `ProjectAvatar`, `ProjectModal`, and cross-domain **Archive** / **Permanent Delete** actions.

**Blocked by:** 04: Frontend — Shared `features/projects` Module, `ProjectAvatar`, `ProjectModal` & Tasks / Archived Views

**Status:** ready-for-agent

- [ ] `/uptime/projects` and `/uptime/projects/$projectId` route by numeric `projectId` (replacing `$projectSlug`) and display each active **Project**'s `ProjectAvatar`, `name`, **Project Key**, `description`, **Tag**s, **Service** count, **Monitor** count, and critical-driven aggregate **Monitor State** badge.
- [ ] Creating or editing a **Project** from `/uptime/projects` or `/uptime/projects/$projectId` uses the shared `ProjectModal` from `features/projects` (removing Uptime's standalone slug-based project modal).
- [ ] Operators can **Archive** or **Permanent Delete** a **Project** from the Uptime **Project** views using the shared archive flow and cross-domain permanent delete confirmation dialog, while continuing to create, edit, and delete **Service**s and **Monitor**s within the **Project**.
- [ ] The Uptime **Overview** (`/uptime`) **Project** health cards and **Global Monitor Explorer** (`/uptime/monitors`) project filters and links use numeric `projectId`, `ProjectAvatar`, and the shared tag catalog, verified via Testing Library route and component tests.

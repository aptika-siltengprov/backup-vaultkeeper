# 05: Frontend — Backups Domain Migration to Shared `Project`, `BackupConfigDialog` & `Global Backup Keys`

**What to build:** Migrate the Frontend Backup Monitoring views and routes from standalone `App`s (`/apps`, `/app-keys`) to the shared **Project** model (`/backups/projects`, `/backups/projects/$projectId`, `/backup-keys`), adding a dedicated `BackupConfigDialog` for webhook/schedule/target settings and lazy **Trigger Token** provisioning.

**Blocked by:** 04: Frontend — Shared `features/projects` Module, `ProjectAvatar`, `ProjectModal` & Tasks / Archived Views

**Status:** ready-for-agent

- [ ] `/backups/projects` and `/backups/projects/$projectId` replace `/apps` and `/apps/$appId`, displaying active **Project**s with `ProjectAvatar`, `name`, **Project Key**, **Tag**s, webhook `url` (or an unconfigured state), **Default Storage Target**, **Backup Schedule**, and **Verification Schedule**.
- [ ] Operators can create a new **Project** or edit a **Project**'s core identity from the Backups views using the shared `ProjectModal`, and can **Archive** or **Permanent Delete** a **Project** with the cross-domain delete confirmation dialog.
- [ ] Operators can open `BackupConfigDialog` on a **Project** to configure or update its Backup webhook `url`, **Default Storage Target**, **Backup Schedule**, and **Verification Schedule**; when saving a webhook `url` for the first time returns a newly generated `trigger_token`, the UI automatically opens the one-time copyable **Trigger Token** modal.
- [ ] On `/backups/projects/$projectId`, operators can generate or regenerate the **Project**'s **Trigger Token** on demand, manage per-**Project** **Backup Key**s, inspect **Backup Job** history and **Backup File Verification** logs, and trigger a manual backup (with the **Trigger** action disabled and explained when no webhook `url` is configured).
- [ ] `/backup-keys` (**Global Backup Keys**) replaces `/app-keys`, listing all **Backup Key**s across active **Project**s with links to `/backups/projects/$projectId`, and the Backup Dashboard (`/`) displays recent **Backup Job**s and metrics referencing **Project**s, verified via Testing Library route and component tests.

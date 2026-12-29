# MeeAtWork

A self-hosted personal multitool and unified workspace for everyday jobs,
tasks, project management, developer workflows, and backup orchestration,
with Better Auth-based authentication supporting two operational modes.

## Language

### Shared Workspace & Identity

**Project**:
The shared top-level entity across Task Management, Backup Monitoring, and Uptime Monitoring, representing a software initiative or self-hosted system managed by the operator. Identified by a unique name, an immutable Project Key, and a Logo (or Identicon fallback).
_Avoid_: App, application, workspace, board, repo, organization, app group

**Project Key**:
A short, immutable uppercase identifier (e.g. `APP`) assigned to a Project at creation and used as the prefix for all Task IDs in that Project. Unique across all existing Projects.
_Avoid_: Slug, project code, prefix, short ID

**Project State**:
The lifecycle visibility of a Project across all domains: `active` or `archived`. Archived Projects are hidden from active navigation and operational schedules until restored.
_Avoid_: Project status, enabled flag

**Logo**:
An operator-uploaded image associated with a Project. When a Project has no Logo, a deterministic Identicon is used as a visual fallback.
_Avoid_: Avatar, icon, app image, brand, emoji

**Identicon**:
An auto-generated deterministic image seeded from the Project's name, used as a visual fallback when a Project has no Logo.
_Avoid_: Default avatar, placeholder image, fallback icon

**Archive**:
A reversible visibility state for a Project or Task that hides it from active views and pauses a Project's operational schedules and API authentication without altering its child records.
_Avoid_: Soft-delete, deactivate, close, hide

**Permanent Delete**:
The irreversible removal of a Project or Task and all of its dependent records across Tasks, Backup Monitoring, and Uptime Monitoring after explicit confirmation.
_Avoid_: Hard-delete, purge, archive

**Tag**:
A freeform label that operators attach to Projects and Uptime Monitors for grouping and filtering. Distinct from a color-coded Task Label and a Backup Key Label.
_Avoid_: Category, label, group

**Project Hub**:
The single unified operator experience for a Project, combining its Task, Backup, and Uptime information in one place: the All Projects view and one Project detail page with a tab per domain.
_Avoid_: Mega UI, project dashboard, project portal, per-domain project page

**All Projects**:
The Project Hub view listing every active Project, switchable between two Display Styles.
_Avoid_: Project list, project index, projects page

**Display Style**:
How All Projects renders Projects: `Wide Card` (one full-width Project Card per row) or `Table` (one row per Project). The operator's choice is remembered.
_Avoid_: View mode, layout, grid/list toggle

**Project Card**:
The full-width summary of a Project in All Projects: its identity plus a curated strip of Task, Backup, and Uptime information. A domain that is not yet configured for the Project appears as "Not configured" rather than being omitted.
_Avoid_: Project tile, project row, project box

**Pinned Project**:
A Project an operator has marked for quick access, shown in the sidebar's Projects group. A pin belongs to one User, survives Archive (hidden while archived, restored on unarchive), and is removed by Permanent Delete.
_Avoid_: Favorite, starred project, bookmark, shortcut

### Backup Monitoring

**Auth Mode**:
The application's authentication configuration: `password` (single-owner,
password-only login with a fixed account) or `full` (multi-user with
email/username sign-up). In `full` mode, public registration is closed
by default.
_Avoid_: Auth type, login mode, auth config

**Closed registration**:
The policy in `full` mode where public sign-up HTTP routes are blocked.
Users can only be created server-side (via CLI or programmatic API).
Registration endpoints return 403. Sign-in and other auth routes are
unaffected.
_Avoid_: Signup limit, disabled sign-up, registration block

**Owner**:
The single pre-seeded user account in password mode, identified by the
fixed email `owner@mail.local`. Created automatically at server startup
if `AUTH_OWNER_PASSWORD` is set.
_Avoid_: Admin, root user, default user

**Seeding**:
The automatic creation of the Owner account at server startup.
Triggered only when `AUTH_OWNER_PASSWORD` is set and no account with
`owner@mail.local` exists yet. Idempotent — skips if the Owner already
exists.
_Avoid_: Bootstrapping, auto-provision, initial user creation

**Backup Key**:
A secret token issued to a Project, used to authenticate its backup API
requests to the monitoring system. Generated once, shown to the operator
exactly once, and individually revocable.
_Avoid_: App key, API key, app token, app secret

**Label**:
A human-assigned name given to each Backup Key at creation (e.g.
"Production Key"). Must be unique per Project among active (non-revoked)
keys. Used to identify keys in listings. Distinct from the Key prefix
— this is operator-chosen, not derived from the key itself.
_Avoid_: Key name, key title, key alias

**Revoke**:
The act of permanently invalidating a Backup Key. A revoked key can no
longer authenticate API requests, and revocation is irreversible.
_Avoid_: Disable key, deactivate key, suspend key, block key

**Status**:
The `active` / `inactive` flag on Storage Targets, set to `inactive`
as part of soft-deletion.
_Avoid_: State, lifecycle phase, enabled flag

**Key prefix**:
The first 8 characters of a Backup Key (e.g. `mw_a1b2c3`), stored in
plaintext for display purposes so operators can identify keys in listings.
_Avoid_: Key ID, key name, key label

**Global Backup Keys**:
A cross-project listing of all Backup Keys across all active Projects,
letting operators audit all keys in one place.
_Avoid_: Global app keys, all keys, key inventory, master key list

**Storage Target**:
A configured storage destination where backup data can be written.
Each target has an immutable type (`s3`, `local`, or `sftp`) and
type-specific configuration fields.
_Avoid_: Storage backend, storage location, repository, vault, destination

**Immutable Type**:
The constraint that a Storage Target's type (`s3`, `local`, or `sftp`)
is set at creation and can never be changed.
_Avoid_: Fixed type, locked type, type constraint

**Connection Test**:
An operator-initiated read-only verification that a Storage Target is
reachable and its credentials are valid. Ephemeral with no history stored.
_Avoid_: Health check, ping, connectivity probe, validation

**Secret Masking**:
The practice of partially or fully hiding secret credentials in API
responses for Storage Targets.
_Avoid_: Redaction, credential obfuscation, secret hiding

**Soft-delete**:
The deletion policy for Storage Targets where records are marked deleted
and `inactive` rather than physically removed, blocked while active Backup
Jobs exist and clearing any Project's Default Storage Target. Historical
Backup Jobs remain downloadable and manually verifiable, while scheduled
verifications skip soft-deleted targets.
_Avoid_: Archive, deactivate, remove

**Trigger Token**:
A secret token issued to a Project for authenticating inbound backup
trigger commands sent from the monitoring system to the Project's backup
endpoint. Each Project has at most one active Trigger Token, which can be
regenerated by the operator.
_Avoid_: Webhook secret, trigger key, command token

**Trigger**:
The act of an operator or schedule commanding a Project to run a backup via
an outbound request authenticated with the Project's Trigger Token. Triggers
are one-at-a-time per Project.
_Avoid_: Start backup, run backup, execute backup, kick off backup

**Backup Job**:
A record tracking a single backup event for a Project and Storage Target,
whether manually Triggered, scheduled, or self-reported. Jobs progress
through `triggered` → `in_progress` → `success`, `failed`, or `rejected`.
_Avoid_: Backup event, backup run, backup task, backup log

**Upload Grant**:
A short-lived, Backup Job-scoped authorization issued to a Project to upload a backup archive (or an individual part of a Multipart Upload) directly to a Storage Target under its isolated job prefix without receiving Storage Target credentials.
_Avoid_: Presigned URL, upload token, temporary credentials, upload ticket

**Multipart Upload**:
A stateful, Backup Job-scoped upload session (`open` → `completed` or `aborted`) that transfers a backup archive to a Storage Target in independent parts under the job's isolated prefix, supporting large archives, streaming, and per-part retry.
_Avoid_: Chunked upload, resumable session, part upload session, MPU

**Default Storage Target**:
The pre-assigned Storage Target for a Project's backups, pre-selected
when triggering a backup but overridable by the operator.
_Avoid_: Primary target, assigned target, preferred target

**Backup Schedule**:
A five-field UTC cron expression configured per Project that defines when the monitoring
system should automatically trigger a backup.
_Avoid_: Trigger schedule, automatic trigger schedule, cron trigger

**Verification Schedule**:
A five-field UTC cron expression configured per Project that defines when the monitoring
system should automatically run a Backup File Verification check.
_Avoid_: Health check schedule, automatic check schedule, file check cron

**Backup File Verification**:
A check that validates the actual existence, size, and integrity of a Backup
Job's file on its associated Storage Target, run automatically when a job
reports completion, on a Verification Schedule, or manually by the operator.
_Avoid_: Backup health check, file check, connection test

**Expected Backup Interval**:
An optional per-Project duration declaring how often a successful Backup Job should complete. Used for Projects that self-report; when a Backup Schedule exists, the expected interval is derived from it instead.
_Avoid_: Backup frequency, heartbeat interval, SLA

**Overdue Backup**:
A derived Backup state, never stored, in which a Project has no successful Backup Job by its next scheduled run (for a Backup Schedule) or within its Expected Backup Interval, plus a grace period.
_Avoid_: Missed backup, stale backup, dead-man's-switch

**Backup Alert**:
An outbound notification emitted by the monitoring system when a Backup Job fails, a scheduled Backup Trigger is rejected by the target, a scheduled Backup File Verification fails, or a Project enters an Overdue Backup state. Distinct from an Uptime Incident.
_Avoid_: Notification, alarm, webhook event, backup incident

### Task & Project Management

**Task**:
A unit of development work within a Project, identified by a permanent monotonic `KEY-number` ID (e.g. `APP-12`) that is never reused after deletion.
_Avoid_: Issue, ticket, card, story, todo

**Task Status**:
A Task's position in the fixed five-stage workflow shared across all Projects: `Backlog`, `To do`, `In progress`, `Testing`, or `Done`. Preserved even when a Task is archived.
_Avoid_: Task state, stage, column, phase

**Task Priority**:
The urgency level of a Task: `None`, `Low`, `Medium`, or `High` (default `None`). Used to order Tasks on the My Focus page and in Table sorting.
_Avoid_: Severity, importance, weight

**Task Type**:
The classification of a Task's work: `Feature`, `Bug`, or `Chore` (default `Feature`).
_Avoid_: Issue type, kind, category

**Subtask**:
A lightweight checklist item inside a Task consisting of a title and completion state. Displayed in the Task detail view and summarized as a completion ratio on the parent Task, never as a standalone card on the Board.
_Avoid_: Child task, sub-issue, checklist item

**Task Comment**:
A Markdown note attached to a Task for progress updates or discussion, authored by a User or via an Agent Key. Displayed chronologically in the Task detail view, summarized as a count on Board cards, and removed on Permanent Delete.
_Avoid_: Note, reply, activity entry, task command

**Task Label**:
A global, color-coded descriptor created inline and attachable to Tasks across any Project. Distinct from a Backup Key Label and a Tag.
_Avoid_: Task tag, category, badge

**Milestone**:
A Project-scoped release or target grouping with a name, optional target date, and Milestone State. A Task belongs to at most one Milestone.
_Avoid_: Sprint, version, epic, release

**Milestone State**:
Whether a Milestone is `open` (selectable when assigning Tasks) or `closed` (hidden from selection pickers while remaining visible on Tasks already assigned to it).
_Avoid_: Milestone status, active/inactive

**My Focus**:
A cross-project home view surfacing non-Done, unarchived Tasks from active Projects across three mutually exclusive sections: `Overdue`, `In progress` (which includes `Testing`), and `Due in the next 7 days`.
_Avoid_: Dashboard, inbox, today view, my tasks

**All Tasks**:
A cross-project directory of all unarchived Tasks from active Projects (including `Done`), paired with a full-month day-count calendar strip for filtering by due date.
_Avoid_: Task list, global tasks, task index, master tasks

**Agent Key**:
A temporary, revocable secret token issued to a User for authenticating AI agents or automated clients against the Task & Project Management API. Generated once, shown once, expires at a mandatory deadline, optionally restricted to specific active Projects, and subject to its own per-key rate limit.
_Avoid_: Agent token, API key, personal access token, PAT

### Uptime Monitoring

**Service**:
A logical component or application tier within a Project (such as a frontend or backend API) that groups related Monitors.
_Avoid_: Component, module, app, resource

**Monitor**:
A configured synthetic probe (`http`, `tcp`, `dns`, or `ssl`) within a Service that periodically checks the availability and response performance of a target endpoint.
_Avoid_: Probe, health check, watcher, ping, sensor

**Assertion**:
A validation rule evaluated against an HTTP Monitor's response (such as status code range, keyword presence, regular expression, header match, or JSONPath value) that must pass for a Check Cycle to succeed.
_Avoid_: Check rule, validator, matcher, condition

**Critical Monitor**:
A Monitor flagged as essential to its parent Service's operation. Only Critical Monitors determine the aggregate health of their parent Service and Project.
_Avoid_: Primary monitor, required check, tier-1 monitor

**Check Cycle**:
A single scheduled evaluation of a Monitor, encompassing the initial request and any configured immediate retries before producing a final outcome.
_Avoid_: Poll, tick, execution run, attempt

**Monitor State**:
The current operational health of a Monitor: `UP`, `DEGRADED`, `DOWN`, `UNKNOWN`, or `PAUSED`. Distinct from the active/inactive Status on Backup Apps and Storage Targets.
_Avoid_: Monitor status, health status, availability state

**Incident**:
A recorded period of unavailability or degradation for a Monitor, opened automatically after consecutive failed Check Cycles (or created manually) and resolved when the Monitor returns to `UP`.
_Avoid_: Outage, alert, downtime event, ticket

### Dependency Tracking

**Dependency Target**:
A configured dependency manifest source belonging to a Project, pointing to a Git repository or local project path (with an optional subdirectory) and an ecosystem (`go`, `php`, or `node`).
_Avoid_: Dependency monitor, repo target, package source, manifest watcher

**Dependency Scan**:
A single scheduled or manual evaluation of a Dependency Target that inspects its manifest and lockfile to identify outdated direct dependencies and known security vulnerabilities.
_Avoid_: Dependency check, audit run, vulnerability poll, scan job

**Git Credential**:
A reusable, encrypted HTTPS access token bound to a single HTTPS origin and shared across one or more Git-backed Dependency Targets matching that origin for authenticating against private repositories.
_Avoid_: Git token, repo secret, PAT entry, git key

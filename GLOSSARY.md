# MeeAtWork

A self-hosted personal multitool and unified workspace for everyday jobs,
tasks, project management, developer workflows, and backup orchestration,
with Better Auth-based authentication supporting two operational modes.

## Language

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

**App**:
A registered self-hosted service that reports its backup activity to
this monitoring system. Each app has its own identity and can push
backup events, logs, and files via API. All apps are either open-source
(modifiable) or custom-built, self-hosted by the operator.
_Avoid_: Application, service, client, target

**Logo**:
An operator-uploaded image associated with an App. Accepted formats:
PNG, JPG, WebP, SVG. Max size: 500KB. Stored on disk in `uploads/logos/`.
When an App has no logo, a generated identicon (via DiceBear API,
seeded by App name) is used as fallback. Logos are cleared (file deleted,
path nulled) when an App is soft-deleted.
_Avoid_: Avatar, icon, app image, brand

**Identicon**:
An auto-generated avatar image from the DiceBear API used as a visual
fallback when an App has no Logo. Generated deterministically from the
App's name, so the same App always gets the same identicon.
_Avoid_: Default avatar, placeholder image, fallback icon

**App Key**:
A secret token issued to an App, used to authenticate that App's API
requests to the monitoring system. Generated once, shown to the operator
exactly once, stored only as a hash. Each App can have multiple active
keys, individually revocable.
_Avoid_: API key, app token, app secret

**Label**:
A human-assigned name given to each App Key at creation (e.g.
"Production Key"). Must be unique per App among active (non-revoked)
keys. Used to identify keys in listings. Distinct from the Key prefix
— this is operator-chosen, not derived from the key itself.
_Avoid_: Key name, key title, key alias

**Revoke**:
The act of permanently invalidating an App Key by setting its
`revoked_at` timestamp. A revoked key can no longer authenticate API
requests. Revocation is irreversible — there is no "un-revoke". The
UI shows revoked keys with a "Revoked" badge and hides the revoke
action for them.
_Avoid_: Disable key, deactivate key, suspend key, block key

**Cascade Soft-Revocation**:
When an App is soft-deleted, all of its active App Keys are
automatically revoked in the same database transaction. The keys'
`revoked_at` is set to the same timestamp as the App's `deleted_at`.
This is an application-level cascade, not a database foreign key
constraint.
_Avoid_: Bulk revoke, cascading delete, key cleanup

**Status**:
The `active` / `inactive` flag on both Apps and Storage Targets. For
Apps, an `inactive` status blocks App Key authentication even if the
key itself is valid. For Storage Targets, status is set to `inactive`
as part of soft-deletion.
_Avoid_: State, lifecycle phase, enabled flag

**Key prefix**:
The first 8 characters of an App Key (e.g. `mw_a1b2c3`), stored in
plaintext for display purposes. Since the full key is shown only once
at creation, the prefix lets operators identify which key is which in
listings. Not a secret — it carries no authentication value.
_Avoid_: Key ID, key name, key label

**Tag**:
A freeform label that operators attach to Apps for grouping and
filtering. Tags are created implicitly when first assigned (no separate
creation step). Multiple Apps can share the same tag. Stored in a
dedicated `tags` table with a many-to-many join through `app_tags`.
_Avoid_: Category, label, group

**Global App Keys**:
A cross-app listing of all App Keys across all non-deleted Apps. Each
entry includes the parent App's name alongside the key metadata, letting
operators audit all keys in one place without navigating to each App
individually. Accessed via a dedicated sidebar page.
_Avoid_: All keys, key inventory, master key list

**Storage Target**:
A configured storage destination where backup data can be written.
Each target has a type (`s3`, `local`, or `sftp`) and its own set of
type-specific configuration fields (credentials, paths, endpoints).
Targets are managed by the operator and will eventually be assigned
to Apps for backup routing. The type is immutable after creation.
_Avoid_: Storage backend, storage location, repository, vault, destination

**Immutable Type**:
The constraint that a Storage Target's type (`s3`, `local`, or `sftp`)
is set at creation and can never be changed. The backend rejects update
requests that attempt to change the type (400 error). The frontend
disables the type selector in edit mode.
_Avoid_: Fixed type, locked type, type constraint

**Connection Test**:
An operator-initiated verification that a Storage Target is reachable
using read-only checks. S3 targets are tested via HeadBucket, local
targets via filesystem access check, and SFTP targets via SSH connect
and SFTP session open. A Connection Test validates reachability and
credentials — not write permissions, capacity, or backup viability.
It is ephemeral (fire-and-forget, no history stored).
_Avoid_: Health check, ping, connectivity probe, validation

**Secret Masking**:
The practice of partially hiding secret credentials in API responses
for Storage Targets. S3 access keys show only the last 4 characters
(`************ABCD`), S3 secret keys and SFTP passwords are fully masked
(`••••••••`), and SFTP private keys show only the first line (the PEM
header). Secret fields for irrelevant target types are omitted entirely.
_Avoid_: Redaction, credential obfuscation, secret hiding

**Soft-delete**:
The deletion policy for Apps and Storage Targets where records are not
physically removed from the database. Instead, `deleted_at` is set to
a timestamp and `status` is set to `inactive`. Soft-deleted records are
excluded from all listings and lookups. For Apps, the logo and Trigger
Token are cleared but App Keys and Backup Job history remain intact.
For Storage Targets, secret credentials are preserved. Hard-delete is
not implemented.
_Avoid_: Archive, deactivate, remove

**Trigger Token**:
A secret token issued to an App for authenticating inbound backup
trigger commands from the monitoring system. Generated once at App
creation, shown to the operator exactly once. Unlike App Keys (hash-only
storage), the plain token is encrypted at rest using `BETTER_AUTH_SECRET`
because the monitoring system must send it in outbound requests. Each
App has exactly one Trigger Token. Can be regenerated from App settings
(replaces old token, shows new one once). Invalidated (nulled) when the
App is soft-deleted.
_Avoid_: Webhook secret, trigger key, command token

**Trigger**:
The act of an operator commanding a monitored App to run a backup.
Initiated from the App detail page, the monitoring system sends an
outbound HTTP POST to the App's fixed endpoint at `/api/backup/trigger`,
authenticated with the App's Trigger Token. The payload contains only
a job ID and a callback URL — no Storage Target credentials. Triggers
are one-at-a-time: a new trigger is rejected if an active Backup Job
already exists for the App.
_Avoid_: Start backup, run backup, execute backup, kick off backup

**Backup Job**:
A record tracking a single backup event, whether manually Triggered by
an operator or self-reported by an App. Each job references an App and
a Storage Target. Jobs progress through statuses: `triggered` →
`in_progress` → `success` or `failed`. Rejected triggers are marked
`rejected`. Self-reported jobs arrive directly as `success` or `failed`.
Jobs are preserved when an App is soft-deleted — they are historical
records, not cascaded.
_Avoid_: Backup event, backup run, backup task, backup log

**Default Storage Target**:
The pre-assigned Storage Target for an App's backups. A nullable
reference on the App record. When triggering a backup, the Default
Storage Target is pre-selected but the operator can override it with
any active Storage Target. The system does not automatically check
availability — the operator decides, with the Status badge serving
as a visual hint.
_Avoid_: Primary target, assigned target, preferred target

**Backup Schedule**:
A cron expression configured per App that defines when the monitoring system should automatically trigger a backup. Stored as a nullable string on the App record.
_Avoid_: Trigger schedule, automatic trigger schedule, cron trigger

**Verification Schedule**:
A cron expression configured per App that defines when the monitoring system should automatically run a Backup File Verification check. Stored as a nullable string on the App record.
_Avoid_: Health check schedule, automatic check schedule, file check cron

**Backup File Verification**:
A check that validates the actual existence and size/integrity of a specific successful Backup Job's file on its associated Storage Target. It can be initiated manually by the operator (user) or automatically (system). Each check execution is recorded in a historical log.
_Avoid_: Backup health check, file check, connection test

### Task & Project Management

**Project**:
A personal workspace representing an app or initiative being built, with a name, emoji icon, immutable Project Key, markdown overview page, and Project State. Independent of a monitored backup App.
_Avoid_: Workspace, board, repo, app

**Project Key**:
A short, immutable uppercase identifier (e.g. `APP`) assigned to a Project at creation and used as the prefix for all Task IDs in that Project. Unique across all existing Projects.
_Avoid_: Slug, project code, prefix, short ID

**Project State**:
The lifecycle visibility of a Project: `active` or `archived`. Archived Projects are hidden from active navigation and My Focus until restored.
_Avoid_: Project status, enabled flag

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

**Task Label**:
A global, color-coded descriptor created inline and attachable to Tasks across any Project. Distinct from an App Key Label and an App Tag.
_Avoid_: Task tag, category, badge

**Milestone**:
A Project-scoped release or target grouping with a name, optional target date, and Milestone State. A Task belongs to at most one Milestone.
_Avoid_: Sprint, version, epic, release

**Milestone State**:
Whether a Milestone is `open` (selectable when assigning Tasks) or `closed` (hidden from selection pickers while remaining visible on Tasks already assigned to it).
_Avoid_: Milestone status, active/inactive

**Archive**:
A reversible visibility state for a Project or Task that hides it from active views without altering its underlying Task Status or child records. Distinct from Backup Monitoring's irreversible Soft-delete.
_Avoid_: Soft-delete, deactivate, close, hide

**Permanent Delete**:
The irreversible removal of a Project or Task and its dependent records after explicit confirmation.
_Avoid_: Hard-delete, purge, archive

**My Focus**:
A cross-project home view surfacing non-Done, unarchived Tasks from active Projects across three mutually exclusive sections: `Overdue`, `In progress` (which includes `Testing`), and `Due in the next 7 days`.
_Avoid_: Dashboard, inbox, today view, my tasks

### Uptime Monitoring

**Project**:
The top-level organizational grouping for uptime monitoring, independent of Backup Apps. A Project groups one or more logical Services.
_Avoid_: Workspace, organization, application, app group

**Service**:
A logical component or application tier within a Project (such as a frontend or backend API) that groups related Monitors. Distinct from a Backup App.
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

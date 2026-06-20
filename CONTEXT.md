# mee-at-work-backup

A self-hosted web application with Better Auth-based authentication
supporting two operational modes.

## Language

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

**App**:
A registered self-hosted service that reports its backup activity to
this monitoring system. Each app has its own identity and can push
backup events, logs, and files via API. All apps are either open-source
(modifiable) or custom-built, self-hosted by the operator.
_Avoid_: Application, service, client, target

**App Key**:
A secret token issued to an App, used to authenticate that App's API
requests to the monitoring system. Generated once, shown to the operator
exactly once, stored only as a hash. Each App can have multiple active
keys, individually revocable.
_Avoid_: API key, app token, app secret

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

**Storage Target**:
A configured storage destination where backup data can be written.
Each target has a type (`s3`, `local`, or `sftp`) and its own set of
type-specific configuration fields (credentials, paths, endpoints).
Targets are managed by the operator and will eventually be assigned
to Apps for backup routing. The type is immutable after creation.
_Avoid_: Storage backend, storage location, repository, vault, destination

**Connection Test**:
An operator-initiated verification that a Storage Target is reachable
using read-only checks. S3 targets are tested via HeadBucket, local
targets via filesystem access check, and SFTP targets via SSH connect
and SFTP session open. A Connection Test validates reachability and
credentials — not write permissions, capacity, or backup viability.
It is ephemeral (fire-and-forget, no history stored).
_Avoid_: Health check, ping, connectivity probe, validation

**Soft-delete**:
The deletion policy for Apps and Storage Targets where records are not
physically removed from the database. Instead, `deleted_at` is set to
a timestamp and `status` is set to `inactive`. Soft-deleted records are
excluded from all listings and lookups. For Apps, the logo is cleared
but App Keys and history remain intact. For Storage Targets, secret
credentials are preserved. Hard-delete is not implemented.
_Avoid_: Archive, deactivate, remove

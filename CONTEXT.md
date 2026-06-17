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

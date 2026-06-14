# mee-at-work-backup

A self-hosted web application with Better Auth-based authentication
supporting two operational modes.

## Language

**Auth Mode**:
The application's authentication configuration: `password` (single-owner,
password-only login with a fixed account) or `full` (multi-user with
email/username sign-up, optionally disabled).
_Avoid_: Auth type, login mode, auth config

**Owner**:
The single pre-seeded user account in password mode, identified by the
fixed email `owner@mail.local`. Created automatically at server startup
if `AUTH_OWNER_PASSWORD` is set.
_Avoid_: Admin, root user, default user

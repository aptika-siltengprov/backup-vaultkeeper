# App Key authentication as a separate mechanism from Better Auth

Apps (external self-hosted services) authenticate their API requests
using App Keys — prefixed random tokens sent as `Authorization: Bearer`
headers, validated by SHA-256 hash lookup in a dedicated `app_keys`
table. This is a separate authentication mechanism from Better Auth
sessions, which serve human users via cookies.

**Considered Options**: Extending Better Auth with API key plugins;
using JWTs (self-contained tokens); using a custom header like
`X-App-Key`.

We picked a standalone key system because Better Auth's session model
is designed for interactive browser users with sign-in flows, not
headless services making programmatic API calls. JWTs were rejected
because revocation requires either short expiry with refresh (complex
for a machine client) or a revocation list (negating the "no DB lookup"
benefit). A custom header was rejected because `Authorization: Bearer`
is universal — every HTTP client supports it, and it's what developers
expect. SHA-256 was chosen over bcrypt for hash storage because keys
carry 256 bits of entropy (no brute-force risk), and the fast lookup
avoids a ~100ms penalty per API call that bcrypt would impose. The
`requireAppKey` middleware lives in `auth-service.ts` alongside
`requireAuth`, extending the deep module pattern (ADR-0001) to cover
all authentication in one place.

## Addendum — authenticateAppKey extraction (2026-06-19)

The authentication *logic* (hash lookup, key validation, `last_used_at`
update, app status checks) was extracted from `auth-service.ts` into
`app-keys-service.ts` — a dedicated domain service for App Keys CRUD
and authentication. The `requireAppKey` Express middleware remains in
`auth-service.ts` as a thin HTTP adapter that delegates to
`authenticateAppKey()` in `app-keys-service.ts`. This follows the
two-layer convention (ADR-0003): HTTP concerns stay in the auth module,
domain logic lives in the service.

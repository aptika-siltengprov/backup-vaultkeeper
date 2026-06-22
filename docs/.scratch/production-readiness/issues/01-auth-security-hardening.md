Status: ready-for-agent

## What to build

Two auth security vulnerabilities that must be fixed together — both relate to how the authentication layer is configured and ordered.

### Part A: Block sign-up in password mode

The `signUpGuard` middleware only blocks `POST /sign-up/` when `authMode === 'full'`. In `password` mode (the default single-owner mode), Better Auth's sign-up endpoint is completely open. The frontend doesn't expose a sign-up form in password mode, but the API endpoint at `POST /api/auth/ba/sign-up/email` is accessible to anyone who knows the URL.

Fix: extend the `signUpGuard` to block sign-up in **both** auth modes. In `password` mode, only the seeded Owner account should ever exist — no new accounts should be creatable via the HTTP API. The server-side `createUser()` function (used by the CLI script) should remain unaffected since it calls Better Auth's API directly, not through HTTP.

### Part B: Rate-limit auth endpoints

The middleware chain in the Express app mounts the rate limiter **after** the Better Auth handler. This means all auth endpoints (sign-in, sign-up, session validation) bypass rate limiting entirely, leaving them vulnerable to brute-force login attempts.

Fix: either move the global rate limiter to run before the Better Auth handler, or add a dedicated tighter rate limiter specifically on the `/api/auth/ba` path (e.g., 20 requests per 5 minutes for sign-in attempts). The second approach is preferred to avoid over-limiting non-auth API routes.

### Tests

- Sign-up returns 403 in both `password` and `full` modes via HTTP API
- Sign-up via CLI `createUser()` still works in both modes (server-side, not HTTP)
- Rapid repeated sign-in attempts are rate-limited (returns 429 after threshold)
- Non-auth API routes are unaffected by the auth-specific rate limiter

## Acceptance criteria

- [ ] `POST /api/auth/ba/sign-up/email` returns 403 in password mode
- [ ] `POST /api/auth/ba/sign-up/email` returns 403 in full mode (existing behavior preserved)
- [ ] CLI `createUser()` script still works in both modes
- [ ] Auth endpoints (sign-in, sign-up) are rate-limited with a dedicated limiter
- [ ] Non-auth API routes retain the existing global rate limiter
- [ ] Route-level tests cover all above scenarios

## Blocked by

None - can start immediately

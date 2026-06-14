# Sign-up guard middleware over Better Auth's disableSignUp

Better Auth's `disableSignUp` config blocks both the public HTTP sign-up
endpoint and the server-side `auth.api.signUpEmail()` call indiscriminately.
We maintained a `BYPASS_SIGNUP_LIMIT` env var to selectively re-enable the
server-side call, but it required env mutation, `vi.resetModules()`, and a
top-of-file hack in the CLI script.

We replaced the env var with a custom Express middleware that blocks sign-up
HTTP routes (`POST */sign-up/*`) in `full` mode and returns 403. Server-side
code calls `auth.api.signUpEmail()` directly without any bypass mechanism.

## Considered Options

- **disableSignUp + BYPASS_SIGNUP_LIMIT** (previous approach) — rejected;
  env mutation and module reloading are fragile, test utility
  (`withBypass()`) is hard to follow, and the env var is undocumented.
- **createAuth(opts) factory** — possible but unnecessary; a singleton with
  layered middleware is simpler and avoids multiple Better Auth instances.
- **Custom middleware** (chosen) — a pure middleware factory
  (`signUpGuard(authMode)`) blocks sign-up routes at the HTTP layer.
  Simple, testable, and server-side calls are unaffected.

## Consequences

- `BYPASS_SIGNUP_LIMIT` env var, `withBypass()` test helper, and the CLI
  env hack are all deleted.
- `auth-service.ts` no longer reads `disableSignUp` or the env var.
- The sign-up guard is a separate module (`signup-guard.ts`) — a pure
  function of auth-mode to Express middleware.
- Tests verify blocking via HTTP supertest calls (deterministic 403).

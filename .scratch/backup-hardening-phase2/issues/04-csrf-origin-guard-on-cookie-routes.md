# 04: Enforce stateless Origin / Sec-Fetch-Site CSRF guard on cookie-authenticated routes

**What to build:** Protect all cookie-authenticated mutating operator endpoints across the application against cross-site request forgery by enforcing a stateless `Origin` / `Sec-Fetch-Site` check inside the shared `requireAuth` middleware, without affecting Backup Key routes or requiring frontend changes.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Inside `requireAuth`, mutating HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) validate browser origin headers against the trusted origin set derived from `config.corsOrigin` and `new URL(config.betterAuthUrl).origin`.
- [ ] If the `Origin` header is present, the request is allowed only when `Origin` exactly matches a trusted origin; otherwise it is rejected with `403 Forbidden`.
- [ ] If `Origin` is absent, the request is allowed only when `Sec-Fetch-Site` equals `same-origin`; requests carrying neither header or any other `Sec-Fetch-Site` value are rejected with `403 Forbidden`.
- [ ] Safe HTTP methods (`GET`, `HEAD`, `OPTIONS`) and Backup Key-authenticated (`requireBackupKey`) routes are unaffected.
- [ ] Unit and integration tests verify trusted `Origin`, `Sec-Fetch-Site: same-origin`, untrusted `Origin` (`403`), cross-site `Sec-Fetch-Site` (`403`), missing both headers (`403`), safe methods, and `requireBackupKey` exemption, and the full backend test suite passes with any cookie-based mutating route tests updated to supply a trusted `Origin`.

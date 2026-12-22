# 02: Enforce Origin-Scoped Git Credentials End-to-End

**What to build:** Scope every reusable **Git Credential** to a single HTTPS `allowed_origin` across database migrations, backend validation/enforcement, and the frontend **Git Credentials** dialog so stored Personal Access Tokens can never be forwarded to arbitrary hosts or sent over plaintext `http://`.

**Blocked by:** 01: Harden SSRF Guard, Git Subprocess, File Containment, and Input Validation

**Status:** ready-for-agent

- [ ] An append-only database migration adds `allowed_origin` to `git_credentials`, backfills unambiguous HTTPS origins for existing credentials whose linked **Dependency Targets** all share one valid `https://` origin, and leaves ambiguous or unlinked legacy credentials unset (`NULL`). Fresh-DB `CREATE TABLE IF NOT EXISTS` definitions include enum `CHECK` constraints without rebuilding existing tables.
- [ ] Creating or updating a **Git Credential** requires `allowed_origin`, accepts bare hostnames (e.g., `github.com` or `git.internal:8443`) and normalizes them to `https://<host>[:port]`, and rejects non-`https:` schemes, paths, embedded credentials, or control characters.
- [ ] Updating a **Git Credential**'s `allowed_origin` returns `409 Conflict` (reporting how many targets mismatch) if one or more currently linked **Dependency Targets** have a different repository origin.
- [ ] Attaching a **Git Credential** to a **Dependency Target** (at create/update time) and building the Git auth environment (at scan time) both reject plaintext `http://` repository URLs, reject unbound (`NULL`) legacy credentials with an actionable error, and enforce exact `origin` equality between `repo_url` and `allowed_origin`.
- [ ] The frontend **Git Credentials** dialog includes the required `allowed_origin` field with normalization helper text, displays `allowed_origin` in credential listings/selectors, and surfaces `409` mismatch errors cleanly.
- [ ] Backend HTTP + SQLite tests and frontend UI tests verify normalization, HTTPS-only enforcement, origin-mismatch rejection, legacy migration backfill/blocking, and `409` conflict handling on credential edits.

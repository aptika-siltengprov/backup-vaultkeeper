# Dependency Tracking Security Hardening, Parser Accuracy, and Operational Resilience

Status: ready-for-agent

## Problem Statement

While Dependency Tracking provides end-to-end visibility into Go, PHP, and Node packages across MeeAtWork Projects, a deep security and reliability audit (and independent revalidation) uncovered 22 confirmed defects across four critical areas:

1. **Security boundaries can be bypassed**: Untrusted Git repositories or local workspaces can use symlinks to read arbitrary container-accessible files; the shared SSRF guard can be bypassed directly via hex-serialized IPv4-mapped IPv6 literals or via HTTP redirects during Git fetches; and stored **Git Credentials** are not bound to an origin, allowing any authenticated operator to exfiltrate decrypted Personal Access Tokens to an arbitrary server or transmit them over cleartext `http://`.
2. **Core dependency and vulnerability accuracy has silent blind spots**: Modern multi-document `pnpm-lock.yaml` lockfiles (including pnpm v10+/v12) and monorepo subdirectories silently drop all real project packages; OSV.dev severity parsing ignores standard CVSS vectors and Go advisory aliases; OSV fixed-version extraction can return Git commit hashes or unrelated major branches; Go `go.sum` historical lines produce false-positive CVEs while single-line `require (...)` emits corrupted entries; Node nested transitive packages are misclassified as direct; PHP mixed-case names create duplicate rows and fail Packagist lookups; and Yarn Berry local workspaces pollute snapshots.
3. **Container stability and manual scan reliability are fragile**: Full npm packuments fetched concurrently inside a 256M `scheduler` container (or uncapped parallel manual scans in `backend`) risk OOM crashes; synchronous manual scans routinely exceed Nginx's 60-second read timeout; container shutdowns leave orphaned `git` processes, leaked `/tmp` directories, and permanently stuck `running` scans; and failed weekly scans wait seven full days before retrying.
4. **Data integrity and UX can silently mislead operators**: Thirty consecutive scan failures prune the last successful **Dependency Scan**, flipping **Project Hub** and global dashboards to zero vulnerabilities while snapshot tables still hold CVEs; transient registry or OSV outages overwrite outdated counts with zeros while the UI labels unchecked/transitive packages `"Up to date"`; concurrent target edits, deletes, stale-scan timeouts, and Project archival race with in-flight scans; and API contracts (`latest_scan`), multi-target failure status, and frontend scan/search state behave inconsistently.

## Solution

Harden the **Dependency Tracking** domain and shared SSRF protection end-to-end across all 22 audit findings:

- **Enforce strict security boundaries**: Close IPv4-mapped/compatible IPv6 and special-range SSRF bypasses across the entire platform; harden Git execution (`core.symlinks=false`, `http.followRedirects=false`, restricted protocols, minimal environment, `O_NOFOLLOW`/realpath-contained bounded file reads); validate all user and manifest inputs; and bind every **Git Credential** to a single HTTPS `allowed_origin` with HTTPS-only enforcement.
- **Restore parser, registry, and OSV accuracy**: Upgrade pure-TS parsers for multi-document pnpm lockfiles, monorepo root lockfiles, Go `go.mod`/`go.sum` MVS build lists, Node top-level vs. nested direct resolution and `npm:` aliases, Yarn Berry workspaces/aliases, lowercase PHP package matching, and SemVer union/wildcard fallback; add CVSS v3/v4 + `GHSA-*`/`CVE-*` alias severity fallback and range-aware fixed-version selection in OSV enrichment; and abort scans on systemic transient registry/OSV outages so last-known-good snapshots are preserved.
- **Make scans resilient and non-blocking**: Switch npm lookups to abbreviated metadata, cap file/response sizes, enforce a global 2-scan concurrency cap (`429` fail-fast) with a dedicated manual-scan rate limiter, raise `scheduler` container memory to 512M, convert manual **Dependency Scans** to async `202 Accepted` with 2-second UI polling (plus 5-minute Nginx timeout defense-in-depth), wire graceful shutdown `AbortSignal` + startup orphan reconciliation, and retry failed scheduled scans after 6 hours.
- **Guarantee state integrity and cohesive UX**: Protect the last successful scan from 30-scan pruning; guard scan completion and target reconfiguration against races; unify `latest_scan` vs. `latest_success_scan` API contracts; surface multi-target failures in **Project Hub** via worst-status precedence; fix `"—"` vs. `"Up to date"` labeling, concurrent scan spinners, debounced global search, **Project** Overview tile coverage, and deep-linking from the global overview.

## User Stories

### Security & Input Hardening

1. As an operator, I want the shared SSRF guard to block IPv4-mapped IPv6 addresses (both dotted-quad and hex-serialized forms), IPv4-compatible IPv6, NAT64, 6to4, Teredo, and multicast ranges, so that private network and cloud metadata endpoints cannot be reached when SSRF protection is enabled.
2. As an operator, I want Git-backed **Dependency Scans** to disable symlink materialization and reject any manifest, lockfile, or subdirectory symlink that escapes the repository or allowed local root, so that a malicious repository or local workspace cannot read arbitrary container files.
3. As an operator, I want Git-backed **Dependency Scans** to refuse HTTP redirects and allow only `http` and `https` Git protocols, so that an external Git URL cannot redirect a scan to internal services or metadata endpoints.
4. As an operator, I want every **Git Credential** to be bound to a single HTTPS `allowed_origin` (accepting bare hostnames like `github.com` and normalizing them to `https://github.com`), so that a stored Personal Access Token can never be forwarded to an unrelated host.
5. As an operator, I want Git **Dependency Targets** with an attached **Git Credential** to reject plaintext `http://` repository URLs and any URL whose origin does not match the credential's `allowed_origin`, so that Personal Access Tokens are never transmitted in cleartext or exfiltrated.
6. As an operator, I want existing **Git Credentials** to be migrated safely by inferring `allowed_origin` when all currently linked **Dependency Targets** share one HTTPS origin, and blocking scans on any remaining unbound credentials until I explicitly configure their origin, so that upgrading neither breaks unambiguous setups nor leaves credentials unrestricted.
7. As an operator, I want editing a **Git Credential**'s `allowed_origin` to be rejected with a clear conflict error if any linked **Dependency Targets** would no longer match, so that I do not silently break scheduled scans.
8. As an operator, I want Git subprocesses to run with a minimal sanitized environment that excludes application secrets and ignores ambient global/system Git configs, so that subprocess execution adheres to least privilege.
9. As an operator, I want malformed JSON parse errors and missing-manifest errors to report generic or target-relative messages without leaking raw file snippets or container realpaths, so that internal paths and file contents are never surfaced in scan history.
10. As an operator, I want repository URLs, Git branches, Git subpaths, and local paths to be strictly validated at **Dependency Target** create/update time (rejecting control characters, NUL bytes, and invalid branch names), so that invalid configurations are rejected immediately rather than failing later at scan time.
11. As an operator, I want untrusted package and module names from manifests to be strictly validated before building outbound Packagist or Go proxy URLs, so that malicious manifests cannot manipulate outbound registry request paths or query strings.
12. As an operator, I want OSV advisory reference URLs to be validated as `http:` or `https:` (falling back to the canonical `osv.dev` URL otherwise), so that unsafe link schemes are never persisted or rendered.
13. As an operator, I want `DEPENDENCY_LOCAL_ROOTS` entries to be validated as absolute paths at startup, so that relative paths cannot silently resolve against an unexpected working directory.

### Memory, Concurrency & Async Manual Scans

14. As an operator, I want npm version lookups to request abbreviated package metadata instead of full packuments, run with reduced concurrency, and enforce byte caps on manifest/lockfile reads and HTTP responses, so that scanning large Node projects does not OOM-kill the `scheduler` or `backend` containers.
15. As an operator, I want the `scheduler` container memory limit increased to 512M alongside payload and concurrency reductions, so that Backup Monitoring, Uptime Monitoring, and Dependency Tracking coexist stably under load.
16. As an operator, I want manual **Dependency Scans** to return `202 Accepted` immediately with the created `running` scan record and execute asynchronously while the UI polls every 2 seconds until completion, so that slow repositories never hit Nginx's 60-second read timeout.
17. As an operator, I want Nginx reverse-proxy configurations to also extend `proxy_read_timeout` to 5 minutes on the manual scan route as defense-in-depth, so that proxy timeouts never interrupt scan handshakes.
18. As an operator, I want the backend to enforce a global cap of 2 concurrent scans (failing fast with `429 Too Many Requests` when full) and a dedicated manual-scan rate limit of 20 requests per 15 minutes, so that parallel scan bursts cannot exhaust container memory or CPU.

### Parser, Registry & OSV Accuracy

19. As an operator, I want multi-document `pnpm-lock.yaml` files (including pnpm v10+/v12) to parse all real project packages across documents, skip package-manager-only sections, support pnpm v5 slash-separated keys, and derive `dev` scope from `importers:`, so that modern pnpm projects report full direct and transitive dependencies and CVEs.
20. As an operator, I want Node **Dependency Targets** configured with a monorepo `subpath` to locate and check out the workspace root lockfile when no lockfile exists inside the subdirectory, so that monorepo sub-packages receive full lockfile and transitive CVE coverage.
21. As an operator, I want Go **Dependency Targets** to treat `go.mod` (including `// indirect`, `replace` directives, and single-line `require (...)`) as the authoritative build list and ignore superseded historical `/go.mod` checksum lines in `go.sum`, so that Go scans do not produce false-positive CVEs or corrupted entries.
22. As an operator, I want Node `package-lock.json` parsing to distinguish top-level direct packages from nested transitive versions of the same package and honor `npm:` package aliases, so that direct/outdated counts are not inflated and aliased CVEs are not missed.
23. As an operator, I want Yarn Berry lockfiles to exclude local `@workspace:` (`0.0.0-use.local`) entries and resolve `@npm:` aliases to their real package names, so that Yarn workspaces report clean snapshots and accurate CVEs.
24. As an operator, I want PHP package names to be normalized to lowercase across `composer.json`, `composer.lock`, and Packagist `/p2/` requests, so that mixed-case PHP dependencies match without duplicate rows or 404 lookup failures.
25. As an operator, I want fallback version specifier parsing to handle `|` union constraints and `x`/`*` wildcards, so that lockfile-less Composer and npm projects do not silently drop valid dependencies.
26. As an operator, I want OSV vulnerability enrichment to parse standard CVSS v3/v4 vectors from `severity[]` and fall back to fetching the first `GHSA-*` or `CVE-*` alias when an advisory (such as `GO-*`) omits severity, so that critical and high vulnerabilities are accurately classified and counted in KPIs.
27. As an operator, I want OSV fixed-version extraction to inspect only `SEMVER`/`ECOSYSTEM` ranges matching the package ecosystem and select the lowest fixed version greater than the installed version, so that the UI never recommends a Git commit hash or an older major branch downgrade.
28. As an operator, I want a **Dependency Scan** to fail and preserve the last-known-good snapshot whenever 50% or more of direct-package registry lookups or matched OSV detail lookups fail with non-404 transient errors, while still tolerating `404`s for private packages, so that registry outages never zero out outdated counts or downgrade severities.

### Scan Lifecycle, Data Integrity & Operational Resilience

29. As an operator, I want 30-scan history pruning to always retain the most recent `status = 'success'` scan per **Dependency Target**, so that 30 consecutive failures never zero out vulnerability and outdated counts in **Project Hub** or the global overview.
30. As an operator, I want the database to enforce at most one `running` scan per **Dependency Target** via a partial unique index and guard scan completion updates with `status = 'running'`, so that stale-scan timeouts or concurrent completions can never corrupt a newer scan's snapshot.
31. As an operator, I want deleting a **Dependency Target** mid-scan to abort scan persistence cleanly without returning an empty HTTP 200 or unhandled foreign-key error.
32. As an operator, I want editing a **Dependency Target**'s ecosystem or source configuration to be rejected with `409 Conflict` while a scan is running, and otherwise clear the stale package/vulnerability snapshot and reset scan timestamps, so that outdated packages from a previous ecosystem or repository are never shown.
33. As an operator, I want scheduled **Dependency Scans** to re-verify that the parent **Project** is not archived right before executing, so that archiving a **Project** mid-scheduler-tick stops remaining queued targets from scanning.
34. As an operator, I want editing non-URL fields on a Git **Dependency Target** (such as pausing its schedule) to skip live DNS/SSRF validation when `repo_url` is unchanged, and creating a target to validate Project status before running DNS lookups, so that a Git host DNS outage does not block target management.
35. As an operator, I want graceful shutdown (`SIGTERM`/`SIGINT`) to abort in-flight `git` subprocesses via `AbortSignal` and clean up temporary directories, and I want startup/periodic reconciliation to fail orphaned `running` scans and prune stale `/tmp` Git directories, so that restarts never leave stuck scans or leaked disk space.
36. As an operator, I want failed scheduled **Dependency Scans** (`daily` and `weekly`) to retry after a 6-hour backoff rather than waiting a full 24 hours or 7 days, while keeping the normal cadence after a successful scan, so that transient failures recover quickly.

### Frontend UX, API Contracts & Query Efficiency

37. As an operator, I want `latest_scan` to consistently mean the latest scan of any status and `latest_success_scan` to carry the last-known-good metrics across targets, overview, and snapshot endpoints, so that API contracts are predictable and consistent.
38. As an operator, I want **Project Hub** summaries (`Project Card`, `All Projects` table, and Project Overview) to aggregate `last_scan_status` across a Project's targets using `failed > running > success > null` precedence, so that a failing target is never masked by another passing target.
39. As an operator, I want the Project Overview tab to include a **Dependencies** summary tile alongside Tasks, Backups, and Uptime, so that all four workspace domains are represented consistently.
40. As an operator, I want the packages table to display `"—"` for transitive or unchecked packages (`!isDirect || latestVersion === null`) and reserve `"Up to date"` strictly for verified current direct dependencies, so that unchecked packages are never mislabeled.
41. As an operator, I want to trigger scans on multiple **Dependency Targets** independently without their loading spinners colliding, see a completion/failure toast when async polling finishes, and have the snapshot and **Project Hub** summaries refresh automatically after mutations and scans.
42. As an operator, I want the global **Dependencies** search input to debounce requests by 250ms, cancel superseded requests with `AbortController`, avoid dev-mode double fetches, and deep-link clicked targets directly to `?tab=dependencies&targetId=<id>`.
43. As an operator, I want vulnerability runtime/dev scope badges to match packages by exact `name@version` rather than package name alone, so that mixed runtime and dev versions of the same package are classified accurately.
44. As an operator, I want the Git ref form label to clearly read `"Branch or tag (optional)"` rather than `"Branch / ref (optional)"`, so that I am not misled into entering unsupported commit SHAs.
45. As an operator, I want target listings and global overview queries to use SQLite window functions instead of N+1 or double full-history queries, so that overview performance stays fast as targets and scan history grow.

## Implementation Decisions

- **Shared SSRF Guard Hardening**:
  - Update the platform SSRF guard to parse IPv6 literals into 128-bit numeric form so IPv4-mapped IPv6 addresses (both dotted-quad and WHATWG hex-serialized `::ffff:xxxx:yyyy`) are unpacked to IPv4 and evaluated against all blocked IPv4 CIDR ranges.
  - Block IPv4-compatible IPv6 (`::/96`), NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`), 6to4 (`2002::/16`), Teredo (`2001:0000::/32`), and multicast (`ff00::/8`) ranges.
- **Git Subprocess & File-Access Hardening**:
  - Pass `-c core.symlinks=false`, `-c http.followRedirects=false`, and `GIT_ALLOW_PROTOCOL=http:https` on every `git` invocation, and thread an `AbortSignal` through the Git runner so shutdown cancels active subprocesses promptly.
  - Build a minimal allowlisted environment for `git` (`PATH`, `TMPDIR`, proxy/TLS env vars, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS=echo`, `LC_ALL=C`), never spreading full `process.env`.
  - Verify `realpathSync` containment on the resolved Git `subpath` directory as well as local paths; read all manifests and lockfiles through a shared bounded regular-file reader using `O_NOFOLLOW`, `fstatSync().isFile()`, `realpathSync` root containment, and a strict maximum file size (e.g., 10–20 MB).
  - Sanitize JSON parse errors and missing-manifest errors to omit raw file snippets and host/container realpaths.
  - Document the residual `git`/`libcurl` DNS-rebinding TOCTOU window as an explicitly accepted trade-off in ADR-0021 rather than introducing a custom IP-pinning HTTP proxy.
- **Origin-Scoped `Git Credential` & Append-Only Migrations**:
  - Add `allowed_origin TEXT` to `git_credentials` via an append-only migration. Backfill `allowed_origin` for existing rows whenever all linked **Dependency Targets** share a single valid `https://` origin; leave ambiguous/unlinked legacy rows `NULL` and reject scans using unbound credentials with an actionable error until configured.
  - Normalize user-supplied `allowed_origin` values (accepting bare hostnames like `github.com` or `git.internal:8443` and normalizing to `https://<host>[:port]`, rejecting non-`https:` schemes, paths, credentials, or control chars).
  - Enforce HTTPS-only `repo_url` and exact `new URL(repoUrl).origin === credential.allowed_origin` match at target create/update time and inside the Git environment builder.
  - Reject `PUT /api/git-credentials/:id` with `409 Conflict` if changing `allowed_origin` would mismatch one or more currently linked targets.
  - Add `CREATE UNIQUE INDEX IF NOT EXISTS idx_dependency_scans_running_target ON dependency_scans(target_id) WHERE status = 'running'` via append-only migration, and add `CHECK` constraints to `CREATE TABLE IF NOT EXISTS` definitions for fresh databases (skipping destructive table rebuilds on existing databases).
- **Input Validation & Route Ordering**:
  - Reject ASCII control characters (`<= 0x1f`, `0x7f`) in `repo_url` and `subpath`, reject NUL bytes in `local_path`, validate `branch` at target create/update time, and enforce absolute paths when parsing `DEPENDENCY_LOCAL_ROOTS` at config load.
  - On `POST` target creation, verify Project modifiability before running DNS/SSRF validation; on `PUT` target update, run DNS/SSRF validation only when `repo_url` is provided or `source_type` switches to `git`.
- **Memory, Rate Limiting & Async Manual Scans**:
  - Send `Accept: application/vnd.npm.install-v1+json` on npm lookups, lower default registry concurrency to `3`, and cap HTTP response bodies for registry and OSV calls.
  - Raise `scheduler` container memory limits from `256M` to `512M` in both Compose manifests.
  - Enforce an in-process global concurrency semaphore of `2` active scans in `backend` (failing fast with `429 Too Many Requests` when saturated) plus a dedicated `20 req / 15 min` rate limiter on the manual scan route.
  - Change `POST /api/dependencies/targets/:targetId/scan` to synchronously validate pre-flight constraints, acquire the concurrency slot, create the `running` scan row, return `202 Accepted` with the `running` scan record, and execute the scan asynchronously in the background (releasing the slot in `finally`). Add a 5-minute `proxy_read_timeout` location block for the manual scan route in both Nginx configurations as defense-in-depth.
- **Pure-TS Parsers, Registries & OSV Enrichment**:
  - Keep all parsers in dependency-free pure TypeScript (per ADR-0021).
  - Fix pnpm lockfile parsing to iterate across all YAML documents' `packages:` sections (skipping `packageManagerDependencies`-only documents), support pnpm v5 `/pkg/ver` keys, and derive pnpm v9 `dev` scope from `importers:`. For Node targets with a `subpath`, include workspace root lockfiles in Git sparse-checkout patterns and walk up (bounded by the repo/allowed root) when no local lockfile exists in the subdirectory.
  - Fix Go parsing to handle single-line `require (...)`, apply `replace` directives, treat `go.mod` (`require` + `// indirect`) as the authoritative build list, and ignore `/go.mod`-only `go.sum` entries for modules already resolved in `go.mod`.
  - Fix Node `package-lock.json` parsing to distinguish top-level `node_modules/<pkg>` from nested transitive paths and honor `entry.name` for `npm:` aliases; fix Yarn Berry parsing to skip `@workspace:` / `0.0.0-use.local` entries and extract real package names from `@npm:` aliases.
  - Normalize PHP package names to lowercase in `composer.json`, `composer.lock`, and Packagist URLs; strictly validate Go module paths and Packagist names before constructing outbound registry URLs; handle `|` unions and `x`/`*` wildcards in fallback version specifier parsing.
  - Upgrade OSV enrichment to parse CVSS v3/v4 vectors from `detail.severity[]` and `affected[].severity`, fall back to a bounded lookup on the first `GHSA-*` or `CVE-*` alias when severity is still missing, filter `extractFixedVersion` to `SEMVER`/`ECOSYSTEM` ranges matching the ecosystem and pick the lowest fixed version above `installed_version`, and validate `http:`/`https:` schemes on `reference_url`.
  - Distinguish `404` (tolerated) from transient network/timeout/`429`/`5xx` errors in registry and OSV detail clients; fail the scan (preserving the last-known-good snapshot) whenever ≥50% of direct-package registry lookups or ≥50% of matched OSV detail lookups fail transiently.
- **Scan Lifecycle, Pruning, Shutdown & Query Optimization**:
  - Exclude each target's latest `status = 'success'` scan ID from 30-scan pruning.
  - Guard `completeScanSuccess` and `completeScanFailure` with `WHERE id = ? AND status = 'running'` and handle mid-scan target deletion cleanly without returning `undefined` or throwing unhandled FK errors.
  - Reject `PUT` changes to ecosystem or source fields (`ecosystem`, `source_type`, `repo_url`, `branch`, `local_path`, `subpath`) with `409 Conflict` when a scan is `running`; when allowed, clear existing snapshot packages/vulnerabilities and reset `last_scan_at`/`last_scan_status` to `null`.
  - Enforce `archivedAt === null` inside scan execution for scheduled scans as well as manual scans.
  - Wire shutdown `AbortSignal` from server and scheduler shutdown handlers into active scans, add startup and periodic reconciliation for orphaned `running` scans and stale `/tmp/meeatwork-dep-git-*` directories, and retry failed scheduled scans (`daily` and `weekly`) after a 6-hour backoff while retaining normal 24h/7d cadence after `success`.
  - Replace N+1 target summary queries and double full-history overview reads with SQLite `ROW_NUMBER() OVER (PARTITION BY target_id ORDER BY id DESC)` window queries.
- **API Contracts & Frontend State/UX**:
  - Standardize `latest_scan` (latest scan of any status) and `latest_success_scan` (last successful scan) across `/targets`, `/overview`, and `/snapshot`.
  - Aggregate **Project Hub** `last_scan_status` across a Project's targets using `failed > running > success > null` precedence.
  - Update the frontend **Dependencies** feature to: poll `/snapshot` every 2 seconds while `latestScan.status === 'running'` (showing completion/failure toast and refreshing targets + `router.invalidate()`), track `scanningTargetIds` as a `Set<number>`, pass `AbortController.signal` to fetches, refresh snapshot + invalidate router on target edits, debounce global search by 250ms, avoid Strict Mode double-fetches, key vulnerability scope maps by `${name}@${version}`, render `"—"` instead of `"Up to date"` when `!isDirect || latestVersion === null`, relabel `"Branch or tag (optional)"`, add `allowed_origin` to the **Git Credentials** dialog, add a **Dependencies** summary tile to Project Overview, deep-link Global Overview rows to `?tab=dependencies&targetId=<id>`, and route all imports through the feature's public barrel.

## Testing Decisions

- **Philosophy**: Tests verify observable external behavior (HTTP status codes, response payloads, persisted SQLite rows, real Git subprocess outcomes, parsed package/vulnerability snapshots, and rendered UI states) rather than private helper internals.
- **Backend HTTP + SQLite seam (existing — `buildApp()` + `supertest` against real SQLite)**:
  - Prior art: existing route integration tests in the `dependencies` and `project-hub` modules.
  - Verify `Git Credential` `allowed_origin` normalization, HTTPS-only enforcement, legacy migration backfill/blocking, and `409` on origin edits with mismatched linked targets.
  - Verify `Dependency Target` CRUD validation (control chars, NUL bytes, CRUD-time `branch`, unchanged-`PUT` DNS skip, `POST` project-before-DNS), reconfiguration `409` while scanning + stale snapshot clearing, async `202 Accepted` manual scans, global 2-scan concurrency cap (`429`) + rate limiter, unified `latest_scan` / `latest_success_scan` contracts, and **Project Hub** `failed > running > success > null` aggregation.
- **Backend Scan, Scheduler & SSRF seam (existing — `runDependencyScan`, `executeDependencySchedulerTick`, `validateUrlNotSSRF`)**:
  - Prior art: existing scanner, scheduler, and `ssrf-guard` test suites.
  - Run against real SQLite, real pure-TS parsers, real SemVer classification, and real temporary fixture directories with only outer I/O (`fetchImpl`, `gitFetcher`, `signal`) injected: cover multi-document pnpm & monorepo root lockfiles, Go `go.mod`/`go.sum` MVS & single-line `require (...)`, Node nested-direct & `npm:` aliases, Yarn Berry `workspace:`/`@npm:`, PHP lowercase matching & Packagist URLs, `semver` `|` & wildcards, OSV CVSS + `GO-*` alias fallback + range-aware `extractFixedVersion` + `reference_url` validation, abbreviated npm metadata header, byte caps, ≥50% transient failure abort, 30-scan pruning preserving last `success`, target-delete/stale-timeout/archive races, `AbortSignal` cancellation, startup orphan reconciliation, and 6-hour failed-schedule retry backoff.
  - Test `validateUrlNotSSRF` directly for IPv4-mapped/compatible IPv6 (`[::ffff:127.0.0.1]`, `[::ffff:7f00:1]`, `[::ffff:169.254.169.254]`), NAT64, 6to4, Teredo, and multicast blocking.
- **Real Git Subprocess Security seam (one new thin integration seam)**:
  - Exercise the real `git` binary via `fetchGitSource` against temporary bare Git repositories and a local HTTP redirect stub (without mocking `git`) to verify `-c core.symlinks=false`, `-c http.followRedirects=false`, `O_NOFOLLOW`/realpath symlink rejection, minimal sanitized env, and `AbortSignal` termination.
- **Frontend UI seam (existing — Vitest + Testing Library + jsdom, mocking only the `dependencies` API client)**:
  - Prior art: existing `dependencies` and `project-hub` component/hook tests.
  - Verify async `202` 2-second polling to completion + toast + `router.invalidate()`, `Set<number>` concurrent scan spinners, `"—"` vs. `"Up to date"`, snapshot refresh on target edit, `"Branch or tag (optional)"`, **Git Credential** `allowed_origin` input & `409` error handling, 250ms debounced global search, Global Overview deep-linking (`?tab=dependencies&targetId=<id>`), and the new **Dependencies** tile in Project Overview.

## Out of Scope

- Building a custom in-process IP-pinning HTTP forward proxy to close the residual `git`/`libcurl` DNS-rebinding TOCTOU window (explicitly accepted in ADR-0021).
- Rebuilding existing SQLite tables in place solely to retrofit `CHECK` constraints on pre-existing databases.
- Adding third-party YAML parsing dependencies or container-installed ecosystem CLIs (`go`, `composer`, `npm`/`pnpm`/`yarn`).
- Outbound vulnerability alerting/webhooks, per-target CVE snoozing/ignoring, SSH Git authentication, private package registries, or automated PR creation.

## Further Notes

- Canonical domain terminology (`Git Credential` updated for HTTPS origin scoping) is recorded in `GLOSSARY.md`.
- Architectural decisions (origin-scoped credentials, Git hardening, accepted DNS-rebinding TOCTOU trade-off, `O_NOFOLLOW`/bounded file reads, and async `202` manual scans) are recorded in `docs/adr/0021-dependency-tracking-architecture.md`.
- Source audit reports: `docs/dependency-tracking-audit.md` and `docs/dependency-tracking-revalidation-audit.md`.

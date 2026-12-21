# Dependency Tracking

Status: ready-for-agent

## Problem Statement

Operators managing Go, PHP, and Node software Projects in MeeAtWork currently have no way to see which Projects have outdated packages or known security vulnerabilities without manually inspecting each repository or running ecosystem-specific CLIs (`go`, `composer`, `npm`/`pnpm`/`yarn`) one by one. Because Projects may live either in remote Git repositories (including private repos) or in local workspace directories—and often span monorepos with multiple ecosystems—operators lack a unified, self-hosted view of dependency health alongside Tasks, Backup Monitoring, and Uptime Monitoring in Project Hub.

## Solution

Add a **Dependency Tracking** domain to MeeAtWork that lets operators attach one or more **Dependency Targets** to any Project, pointing to either a Git repository or an allowlisted local project path (with an optional subdirectory) for `go`, `php`, or `node`. MeeAtWork runs **Dependency Scans** on a per-target schedule (`daily`, `weekly`, or `manual`) or on demand, using pure TypeScript manifest/lockfile parsers, public package registry lookups, and the OSV.dev batch vulnerability API—without requiring Go, PHP, Composer, or package-manager CLIs inside the backend container. Scan results surface in three places: a **Dependencies** tab on the Project detail page, a **Dependencies** summary strip on each **Project Card** and the **All Projects** table, and a global **Dependencies** overview page across all active Projects.

## User Stories

1. As an operator, I want to add a Git-backed Dependency Target to a Project with a repository URL, optional branch or ref, optional subdirectory path, ecosystem (`go`, `php`, or `node`), and schedule preset, so that I can track dependencies for remote repositories and monorepo sub-packages.
2. As an operator, I want to add a local-path Dependency Target to a Project with a path inside a configured local root directory, optional subdirectory path, ecosystem, and schedule preset, so that I can track dependencies for local workspaces without pushing to a remote Git server.
3. As an operator, I want to attach multiple Dependency Targets to a single Project, so that a Project containing both a Go backend and a Node frontend (or multiple repositories) is tracked under one unified Project.
4. As an operator, I want a Git Dependency Target with no branch specified to default to the remote repository's default branch (`HEAD`), so that I do not have to hardcode `main` or `master` for every repository.
5. As an operator, I want local-path Dependency Targets to be rejected if the path escapes the operator-configured `DEPENDENCY_LOCAL_ROOTS` or if local roots are not configured, so that path traversal cannot expose arbitrary files on the host or container.
6. As an operator, I want to create reusable Git Credentials storing an HTTPS Personal Access Token with a human-readable label, so that I can authenticate private repositories across GitHub, GitLab, Gitea, Forgejo, or Bitbucket without duplicating tokens per target.
7. As an operator, I want Git Credential tokens to be encrypted at rest and hidden via Secret Masking in API responses, so that stored tokens are never exposed in plaintext after creation or update.
8. As an operator, I want to update or rotate a Git Credential's token once and have all linked Dependency Targets immediately use the rotated token, so that credential rotation is low-friction.
9. As an operator, I want deletion of a Git Credential that is currently referenced by one or more Dependency Targets to be blocked with a clear error message, so that I cannot accidentally break private repository scans.
10. As an operator, I want to edit or delete any Dependency Target on a Project, so that I can adjust schedules, paths, branches, or credentials as a Project evolves.
11. As an operator, I want to trigger a manual Dependency Scan on a Dependency Target on demand, so that I can verify dependency health immediately after updating packages or configuring a new target.
12. As an operator, I want Dependency Scans to run automatically on a per-target schedule (`daily`, `weekly`, or `manual`, defaulting to `daily`), so that dependency health stays current without manual intervention.
13. As an operator, I want each Dependency Scan of a Git target to use a shallow sparse checkout fetching only the relevant manifest and lockfiles and to record the resolved commit SHA, so that scans are fast, lightweight, and traceable to an exact commit.
14. As an operator, I want Git target URLs to respect the application's SSRF guard configuration, so that outbound Git fetches follow the same network security posture as Backup Triggers and Uptime Monitors.
15. As an operator, I want Go Dependency Targets to parse `go.mod` (direct dependencies) and `go.sum` (locked/transitive modules) and query the Go module proxy for latest versions, so that Go projects are accurately tracked without installing the Go toolchain.
16. As an operator, I want PHP Dependency Targets to parse `composer.json` (direct `require` and `require-dev`) and `composer.lock` (locked/transitive packages) and query Packagist for latest versions, so that PHP projects are accurately tracked without installing PHP or Composer.
17. As an operator, I want Node Dependency Targets to parse `package.json` (`dependencies` and `devDependencies`) and any of `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock` (falling back to `package.json` alone when no lockfile is present) and query the npm registry for latest versions, so that Node projects using npm, pnpm, or Yarn are all supported.
18. As an operator, I want outdated direct dependencies to be classified by SemVer update type (`major`, `minor`, `patch`), skipping prerelease versions unless the currently installed version is already a prerelease, so that I can prioritize risky major upgrades separately from routine patches.
19. As an operator, I want both runtime and development dependencies (`devDependencies`, `require-dev`) to be tracked and clearly labeled with a `dev` indicator and filter, so that I can distinguish production risk from build/test tooling.
20. As an operator, I want every Dependency Scan to query OSV.dev in batch for known security vulnerabilities across both direct and transitive dependencies (whenever a lockfile is present), so that hidden transitive CVEs are surfaced alongside direct package advisories.
21. As an operator, I want each vulnerability finding to display its advisory ID (e.g., GHSA/CVE), severity level, affected package name and installed version, fixed version (if available), summary, and reference link, so that I have enough context to remediate it quickly.
22. As an operator, I want MeeAtWork to retain the full package and vulnerability list for the latest successful Dependency Scan of each target alongside a compact scan history log (timestamp, status, commit SHA, outdated/vulnerability counts, and error message for recent runs), so that I can inspect current state and diagnose failed scans without unbounded SQLite growth.
23. As an operator, I want a failed Dependency Scan (e.g., invalid token, unreachable repo, missing manifest, or registry timeout) to record the failure in scan history without erasing the last successful dependency snapshot, so that transient errors do not wipe out visibility.
24. As an operator, I want a Dependencies tab on each Project's detail page in Project Hub where I can manage Dependency Targets, trigger scans, browse the latest outdated and vulnerable packages with filters (severity, update type, dev vs. runtime, search), and inspect recent scan history, so that all dependency work for a Project lives in one place.
25. As an operator, I want each Project Card and row in All Projects to display a Dependencies summary strip (showing vulnerability and outdated counts, or "Not configured" when no targets exist), so that I can spot dependency issues while scanning my Projects.
26. As an operator, I want a global Dependencies overview page in the sidebar listing all active Dependency Targets and aggregate vulnerability/outdated counts across all active Projects, with filtering by ecosystem, Project, or vulnerability presence, so that I can triage dependency health across my entire workspace at once.
27. As an operator, I want archiving a Project to automatically pause its scheduled Dependency Scans and hide its targets from active global views, while restoring the Project resumes scanning, so that Dependency Tracking behaves consistently with Task Management, Backup Monitoring, and Uptime Monitoring.
28. As an operator, I want permanently deleting a Project to cascade and remove all of its Dependency Targets, Dependency Scans, and snapshot findings, so that no orphaned dependency records remain.

## Implementation Decisions

- **New vertical domain module**: Create a dedicated `dependencies` backend module and `dependencies` frontend feature following the repo's vertical slice architecture and strict domain isolation (all cross-domain access flows through the module's public barrel).
- **Database schema**: Add SQLite tables via append-only migrations for:
  - `git_credentials`: reusable encrypted HTTPS PAT credentials (`id`, unique `label`, encrypted `token_encrypted`/`iv`/`auth_tag`, optional `username`, `created_at`, `updated_at`).
  - `dependency_targets`: 1:N child of `projects` (`ON DELETE CASCADE`), storing `source_type` (`git` | `local`), `ecosystem` (`go` | `php` | `node`), `name`/display label, `repo_url`, `branch` (nullable, defaults to remote `HEAD`), `git_credential_id` (nullable FK to `git_credentials` with `ON DELETE RESTRICT`), `local_path`, `subpath` (nullable), `schedule` (`daily` | `weekly` | `manual`, default `daily`), `last_scan_at`, `last_scan_status`, and timestamps.
  - `dependency_scans`: compact scan history log per target (`ON DELETE CASCADE`), storing `status` (`running` | `success` | `failed`), `trigger_type` (`manual` | `scheduled`), `commit_sha` (nullable), `total_packages`, `direct_packages`, `outdated_major`, `outdated_minor`, `outdated_patch`, `vuln_critical`, `vuln_high`, `vuln_medium`, `vuln_low`, `error_message`, `started_at`, `finished_at`. Retain the most recent 30 scans per target and prune older rows on scan completion.
  - `dependency_packages` and `dependency_vulnerabilities`: latest full snapshot per target (`ON DELETE CASCADE`), replaced atomically inside a SQLite transaction only when a scan succeeds. Packages record `name`, `current_version`, `latest_version`, `update_type` (`none` | `patch` | `minor` | `major`), `is_direct`, `is_dev`, and `ecosystem`. Vulnerabilities record `package_name`, `installed_version`, `advisory_id`, `aliases_json`, `severity` (`critical` | `high` | `medium` | `low` | `unknown`), `fixed_version`, `summary`, and `reference_url`.
- **Source acquisition**:
  - **Git**: Add `git` to the production backend Docker image. Execute a shallow sparse checkout (`--depth=1 --filter=blob:none --no-checkout`) into an isolated temporary directory, checkout only the target's manifest and lockfile paths (under `subpath` if set), capture the resolved `HEAD` commit SHA, read the files, and always clean up the temporary directory in a `finally` block. Pass HTTPS PAT credentials via `GIT_ASKPASS` or transient HTTP header config (never embedding secrets in URLs or logs). Enforce the existing SSRF guard on `repo_url` when `SSRF_GUARD_ENABLED` is true.
  - **Local Path**: Introduce an optional environment variable `DEPENDENCY_LOCAL_ROOTS` (comma-separated absolute directories; empty/unset disables local-path targets). Validate every local target path (plus optional `subpath`) via `safeJoin` against an allowed root both at target creation/update time and at scan execution time.
- **Pure TypeScript parsing, registry lookups, and CVE scanning**:
  - Implement pure, side-effect-free parsers for Go (`go.mod`, `go.sum`), PHP (`composer.json`, `composer.lock`), and Node (`package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`).
  - Query public registries over HTTP with bounded concurrency and request timeouts: Go module proxy (`proxy.golang.org`), Packagist (`repo.packagist.org/p2/`), and npm (`registry.npmjs.org`). Classify outdated direct dependencies using SemVer comparison (`major` / `minor` / `patch`), ignoring prereleases unless the installed version is already a prerelease.
  - Query OSV.dev batch endpoint (`api.osv.dev/v1/querybatch`) with ecosystem-appropriate package names and locked versions (direct + transitive when a lockfile is present), chunking large dependency lists and fetching advisory details for matched vulnerability IDs.
- **Scheduling and concurrency**:
  - Export `executeDependencySchedulerTick(now)` from the `dependencies` module and invoke it from the existing `scheduler` process (no additional container in Compose).
  - Select active targets belonging to non-archived Projects whose schedule is `daily` (due when `>= 24h` since `last_scan_at` or never scanned) or `weekly` (due when `>= 7d` since `last_scan_at` or never scanned). Guard against overlapping ticks and prevent concurrent scans on the same target.
- **API & validation contracts**:
  - Expose authenticated REST endpoints under `/api/dependencies/...` (targets CRUD, manual scan trigger, latest snapshot & scan history retrieval, global overview) and `/api/git-credentials/...` (CRUD with Secret Masking and delete-in-use `409` conflict protection).
  - Follow dual Zod validation (backend and frontend schemas per ADR-0006) and reuse the existing AES-256-GCM encryption utility (per ADR-0007).
- **Project Hub & UI integration**:
  - Export `getDependenciesSummariesByProjectIds(projectIds)` from the `dependencies` module barrel and compose it into `Project Hub` summaries (per ADR-0015), extending `Project Card` and `All Projects` table with a Dependencies summary strip ("Not configured" when no targets exist).
  - Add a **Dependencies** tab on the Project detail page and a global **Dependencies** overview route in the sidebar navigation. Manage reusable **Git Credentials** from the global Dependencies page (or a dedicated settings dialog/tab within it).
- **ADR**: Record the architectural trade-offs in `docs/adr/0021-dependency-tracking-architecture.md`.

## Testing Decisions

- **Philosophy**: Tests verify observable external behavior (HTTP responses, persisted SQLite state, parsed findings, rendered UI states) rather than internal helper implementation details.
- **Backend HTTP + SQLite seam (existing)**: Use `buildApp()` + `supertest` against the real SQLite test database (following `project-hub.routes.test.ts` prior art) to test:
  - Auth guard (`401` when unauthenticated) on all Dependency Tracking and Git Credential endpoints.
  - `Git Credential` CRUD, encryption at rest, Secret Masking in responses, and `409` rejection when deleting a credential referenced by a target.
  - `Dependency Target` CRUD for both `git` and `local` sources, validation errors, `DEPENDENCY_LOCAL_ROOTS` allowlist enforcement and path-traversal rejection, and `Project` Archive / Permanent Delete cascading behavior.
  - `Project Hub` summary aggregation (`/api/project-hub/summaries`) including configured and unconfigured Projects.
- **Scan execution & scheduler seam (one new external-I/O seam + existing scheduler tick seam)**:
  - Run the `Dependency Scan` orchestrator end-to-end against real SQLite, real manifest/lockfile parsers, and real SemVer classification, stubbing only the outer I/O edge:
    - Stub global `fetch` (or injected HTTP client) to simulate `proxy.golang.org`, `repo.packagist.org`, `registry.npmjs.org`, and `api.osv.dev/v1/querybatch` responses, partial failures, and timeouts.
    - Test local-path targets against real temporary fixture directories containing Go, PHP, and Node manifests/lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, and `package.json`-only fallback).
    - Inject a thin Git source fetcher seam to test branch/default-`HEAD` resolution, commit SHA recording, PAT usage, SSRF rejection, and failure preservation of the last good snapshot.
  - Test `executeDependencySchedulerTick(now)` directly against real SQLite (following `scheduler-resilience.test.ts` prior art) for `daily`/`weekly`/`manual` due-target selection, skipping archived Projects, overlap prevention, and scan history pruning.
- **Frontend UI seam (existing)**: Use Vitest + Testing Library + jsdom, mocking only the `dependencies` feature API client, to test:
  - Project detail **Dependencies** tab (empty state, adding/editing/deleting targets, triggering manual scans, filtering by severity/update type/dev flag, viewing scan history and error states).
  - `Project Card` and `All Projects` Dependencies summary strip ("Not configured" vs. outdated/vulnerability counts).
  - Global **Dependencies** overview page and `Git Credential` management flows.

## Out of Scope

- Outbound webhook or email alerts when new vulnerabilities or outdated packages are detected (deferred to v2).
- Per-target ignored packages or suppressed/snoozed CVE advisories (deferred to v2).
- SSH private key authentication for Git repositories (HTTPS PAT only in v1).
- Private package registries (private npm `.npmrc`, private Packagist, private `GOPROXY`).
- One-click "Create Task" integration from a dependency finding into Task Management (deferred to v2).
- Ecosystems beyond Go, PHP, and Node (e.g., Python, Rust, Ruby, Java).
- Automated pull-request creation or package upgrading (read-only monitoring only).

## Further Notes

- New domain terms `Dependency Target`, `Dependency Scan`, and `Git Credential` have already been recorded under **Dependency Tracking** in `GLOSSARY.md`, avoiding any collision with Uptime Monitoring's `Monitor`.
- Architecture trade-offs are documented in `docs/adr/0021-dependency-tracking-architecture.md`.

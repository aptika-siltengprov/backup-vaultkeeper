# Changelog

## [0.4.1](https://github.com/aptika-siltengprov/backup-vaultkeeper/compare/v0.4.0...v0.4.1) - 2026-12-29

### Fixes

- Replace `@pandatix/js-cvss` with `ae-cvss-calculator` in Dependency Tracking to fix Node.js 24 `ERR_MODULE_NOT_FOUND` errors in production containers and guard partial or invalid CVSS vectors.

## [0.4.0](https://github.com/aptika-siltengprov/backup-vaultkeeper/compare/v0.3.0...v0.4.0) - 2026-12-29

### Features

- Add Markdown Task Comments with Owner and Agent Key author support.
- Add per-column display limits and "Show more" controls to the Task board.
- Move manual Dependency Scans to async `202` polling and reduce memory usage to prevent OOM failures.
- Unify Dependency Scan contracts, Project Hub status summaries, and Dependency Tracking UX polish.

### Fixes

- Reveal container-dropped Task cards when moved across columns at or past the column display limit.
- Fail closed on Auth Mode checks and properly resolve Agent Key authors for Task Comments.
- Use official CVSS scoring for vulnerability severity and fix Packagist severity lookups.
- Improve ecosystem parsers, monorepo lockfile handling, and SemVer comparison accuracy.
- Improve OSV severity parsing, outage resilience, and package status UI.
- Harden Dependency Scan lifecycle, history pruning, graceful shutdown, and retry backoff.
- Resolve review findings across summaries, polling, and module boundaries.
- Update the Git target frontend test fixture to populate `latestSuccessScan` to match the target card contract.

### Security

- Enforce origin-scoped Git Credentials end-to-end (`allowed_origin` validation and binding).
- Harden SSRF guards, Git subprocess execution, and local file containment for Dependency Targets.

### Migrations

- Automatically create the `task_comments` table and index on startup.
- Add `allowed_origin` to `git_credentials` and backfill legacy credentials bound to a single HTTPS origin.
- Enforce `CHECK` constraints on new Dependency Tracking tables and add a partial unique index ensuring at most one running scan per Dependency Target.

## [0.3.0](https://github.com/aptika-siltengprov/backup-vaultkeeper/compare/v0.2.0...v0.3.0) - 2026-12-21

### Features

- Add Dependency Tracking for Node.js, Go, and PHP projects.
- Support local and Git-backed Dependency Targets with sparse checkout.
- Detect outdated direct dependencies and known vulnerabilities through public registries and OSV.
- Add manual and scheduled Dependency Scans with automatic history pruning.
- Add a global Dependencies overview, Project Hub summaries, search, and severity filters.

### Fixes

- Prevent concurrent scans across processes and recover stale scans.
- Preserve last successful scan results when subsequent scans fail.
- Track vulnerabilities with unknown severity and improve scan error feedback.
- Align local development with Node.js 24 and correct backup test database cleanup.

### Security

- Add encrypted, masked, reusable Git Credentials for private HTTPS repositories.
- Harden Git fetching and restrict local Dependency Targets to explicitly allowed directories.

### Migrations

- Automatically create SQLite tables for Git Credentials, Dependency Targets, scans, packages, and vulnerabilities during startup.

### Configuration

- Add `DEPENDENCY_LOCAL_ROOTS` for comma-separated absolute directories. Local Dependency Targets are disabled by default.
- Mount permitted directories into the backend and scheduler containers when using local Dependency Targets.

## [0.2.0] - 2026-12-14

### Features

- Add temporary agent keys and rate-limited tasks API (`e6d71d1`)
- Add `/tasks` cross-project directory and month strip (`d69b146`)
- Add pinned project hover grid menu and detail tab icons (`0b2d7a7`)

### Fixes

- Use `INT` instead of `SIGINT` in `Makefile` `dev` trap (`5c9500b`)

### Configuration

- Increase default API rate limit to 500 (`099e98a`)

[0.2.0]: https://github.com/aptika-siltengprov/backup-vaultkeeper/compare/v0.1.1...v0.2.0

## [0.1.1] - 2026-12-13

### Configuration

- Removed explicit `name:` overrides on Docker Compose volumes and the `default` network in `compose.yaml` and `compose.prod.yaml` so all volumes and networks are scoped to the Compose project prefix (`<project>_*`). Existing deployments using the previous unprefixed names (`meebackup-db`, `meebackup-uploads`, `meebackup-backups`, `meebackup-rustfs`, `meebackup-network`) will need data migrated or `COMPOSE_PROJECT_NAME` / external volumes configured.

## [0.1.0] - 2026-12-13

Initial release of **MeeAtWork**, a self-hosted personal multitool and unified workspace for Project Hub, Task Management, Backup Monitoring, and Uptime Monitoring.

### Features

- **Project Hub & Task Management**: Unified Project directory (`All Projects` with `Wide Card` and `Table` display styles, pinned projects, archive/restore, and permanent delete) alongside task boards, milestones, subtasks, and task labels.
- **Backup Monitoring & Orchestration**:
  - Storage Targets supporting S3 (including split-horizon `s3_public_endpoint` for upload grants), SFTP, and local filesystem drivers.
  - Project backup schedules via cron with scheduler overlap lock, bounded concurrency, persisted minute catch-up, and health heartbeats.
  - Direct single-part and S3 multipart upload/download workflows, client Backup Keys, Trigger Tokens, and backup file verification.
  - Backup observability with verification health surfacing across the dashboard and Project Hub, plus overdue backup alerts (with persisted cooldown) and failure webhook alerts.
  - Built-in client integration documentation (`/client-docs`).
- **Uptime Monitoring**: Uptime projects, services, monitors, tags, metrics, and incident tracking with background check worker.
- **Authentication & Deployment**: Better Auth supporting `password` and `full` auth modes, Express 5 + SQLite (`better-sqlite3`) backend, React 19 SPA frontend, Nginx gateway, and Docker Compose production/local setups.

### Fixes & Security

- Hardened SSRF guards on alert webhooks, path traversal prevention on backup downloads, S3 key normalization, and concurrent `/result` and multipart `/complete` idempotency.
- Decoupled backup-client rate limiting from browser IP rate limiting and aligned Better Auth `meeatwork` cookie prefix.

[0.1.1]: https://github.com/aptika-siltengprov/backup-vaultkeeper/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/aptika-siltengprov/backup-vaultkeeper/releases/tag/v0.1.0

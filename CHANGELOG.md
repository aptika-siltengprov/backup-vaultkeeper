# Changelog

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

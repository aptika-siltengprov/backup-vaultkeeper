# Independent Uptime Monitoring domain on SQLite queue and tiered rollups

> **Note**: The decision to maintain a separate `uptime_projects` and `uptime_tags` hierarchy decoupled from `projects` and `tags` is superseded by [ADR-0014](./0014-unified-project-entity-across-domains.md), which unifies `Project` and `Tag` across Tasks, Backup, and Uptime.

Uptime Monitoring (`Project` → `Service` → `Monitor`) is implemented as an independent domain within the existing SQLite database, with no foreign-key coupling to Backup Management (`apps`, `storage_targets`, `backup_jobs`). Scheduled checks are dispatched via a 10-second scheduler loop into an SQLite-backed durable queue table (`uptime_check_queue`) with atomic lease locking, executed by a dedicated standalone Node.js worker process (`uptime-worker.ts`), and stored using tiered retention (14 days of raw check results + 1 year of hourly rollup aggregates).

## Considered Options

- **Domain coupling**: Linking `Monitor`s directly to Backup `App`s vs an independent `Project` → `Service` → `Monitor` hierarchy.
  - *Independent hierarchy (chosen)*: Uptime Monitoring tracks arbitrary HTTP, TCP, DNS, and SSL endpoints (many of which have no backup agent), so coupling to `apps` would force artificial records and pollute both domains.
- **Database & queue infrastructure**: PostgreSQL + external broker (Redis/BullMQ) vs SQLite WAL + SQLite-backed lease queue.
  - *SQLite WAL + DB queue (chosen)*: Preserves Vaultkeeper's zero-external-dependency self-hosted deployment model while isolating network probe execution in a separate worker process/container.
- **Time-series retention**: Retaining 90 days of raw per-minute probe rows (~65M rows for 500 monitors) vs 14-day raw results + 1-year hourly rollups (`hourly_metrics`).
  - *Tiered 14-day raw + 1-year hourly rollup (chosen)*: Keeps SQLite storage compact and queries fast while preserving granular recent diagnostics and long-term P95/uptime trends.
- **Probe types in unprivileged containers**: Including raw ICMP Ping in MVP vs `http` (with composable assertions), `tcp`, `dns`, and `ssl`.
  - *Deferring ICMP (chosen)*: Avoids `CAP_NET_RAW` container privilege requirements in the initial release.

# Storage Target single-table design with type-specific columns

Storage Targets use a single `storage_targets` table with explicit
nullable columns for each type's configuration fields (e.g.
`s3_endpoint`, `sftp_host`, `local_path`), rather than a generic JSON
`config` blob or separate tables per type. Type-conditional validation
is enforced in the service layer via Zod `superRefine`, not by database
constraints.

**Considered Options**: JSON `config` column with per-type schemas;
separate tables per type (`storage_targets_s3`, `storage_targets_local`,
etc.); single table with explicit columns.

We picked explicit columns because the three types have a known, fixed
set of fields — there is no dynamic schema discovery benefit from JSON.
Explicit columns give type-safe queries (`WHERE s3_bucket = ?`),
straightforward Zod validation, and simple frontend form bindings
without runtime key-path lookups. The trade-off is nullable columns
that are only relevant for one type, but with only three types the
table stays readable. A JSON blob was rejected because it would push
validation and querying into application-level JSON parsing on every
read, and SQLite's JSON functions are less ergonomic than column
access. Separate tables were rejected because they fragment a single
concept (a storage target) across multiple tables, complicating
listings, soft-delete, and the future App ↔ Target join. If a fourth
type is added later (e.g. WebDAV), new nullable columns are added via
a migration — a one-time cost, not an architectural change.

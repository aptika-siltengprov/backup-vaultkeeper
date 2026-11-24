# 01: Idempotent concurrent /result retry handling

**What to build:** Make `POST /api/backup-jobs/:id/result` safe under concurrent client retries during Backup File Verification. When two requests for the same Backup Job race through verification, the final status check and status transition must run atomically inside a SQLite transaction so the second request returns `200 OK` with the persisted Backup Job when its payload matches idempotently, or `409 Conflict` when its payload conflicts with the already-terminal Backup Job (never `400 Invalid status transition`). Document `/result` retry idempotency in `CLIENT.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] When a Backup Job transitions to `success` or `failed` while a concurrent `/result` request is awaiting Backup File Verification, the second request re-checks terminal state inside a SQLite transaction before calling status update.
- [ ] A concurrent `/result` retry whose payload matches the persisted terminal Backup Job (`status`, `file_name`, `bytes_uploaded`, `sha256`, `error_message`) returns `200 OK` with the persisted Backup Job.
- [ ] A concurrent `/result` retry whose payload conflicts with the persisted terminal Backup Job returns `409 Conflict` instead of `400 Invalid status transition`.
- [ ] Existing non-concurrent `/result` behavior (verification failure marking job `failed`, `503` transient storage unavailability refreshing the lease, and pre-verification idempotency checks) remains intact.
- [ ] `CLIENT.md` documents `/result` retry idempotency guarantees.
- [ ] HTTP API tests against real SQLite verify both concurrent idempotent `200 OK` replay and concurrent conflicting `409 Conflict` rejection.

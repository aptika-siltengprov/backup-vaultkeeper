# 08: Remove `callback_url` from outbound Triggers and rewrite client integration docs

**What to build:** Outbound **Trigger** commands no longer send `callback_url`, eliminating **Backup Key** exfiltration via hijacked trigger endpoints, and client integration and repository documentation accurately match the hardened backup contract.

**Blocked by:** 04: Add explicit self-reported `/start` lifecycle and retire `/report`; 05: Enforce job-bound Storage Target credentials and per-Project path isolation; 06: Verify uploaded files server-side before confirming `success` and record SHA-256; 07: Add streaming upload for `local` Storage Targets and shared Compose volume

**Status:** ready-for-agent

- [ ] Outbound **Trigger** HTTP requests send `{ job_id, storage_target_id }` only, omitting `callback_url` from the payload while leaving the historical database column intact without destructive rebuilds.
- [ ] Client integration documentation is rewritten end-to-end to cover `/start`, job-bound `/credentials`, `PUT /api/backup-jobs/:id/upload` for `local` targets, `<project_id>/<job_id>/` naming, `/heartbeat`, required completion fields (`bytes_uploaded`, optional `sha256`), retired `/report`, UTC schedules, and constructing all API URLs exclusively from `BACKUP_MONITOR_URL`.
- [ ] Repository documentation is updated wherever it contradicts the hardened flow (including accurately describing **Backup Key** SHA-256 hashing).
- [ ] Tests verify outbound **Trigger** request payloads contain `job_id` and `storage_target_id` without `callback_url`.

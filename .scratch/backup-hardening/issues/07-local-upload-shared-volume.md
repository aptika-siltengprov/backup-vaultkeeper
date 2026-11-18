# 07: Add streaming upload for `local` Storage Targets and shared Compose volume

**What to build:** Containerized or remote backup clients can upload archives to `local` **Storage Target**s over HTTP while MeeAtWork computes size and SHA-256 during streaming and shares one persistent backup volume between the API server and scheduler containers.

**Blocked by:** 05: Enforce job-bound Storage Target credentials and per-Project path isolation; 06: Verify uploaded files server-side before confirming `success` and record SHA-256

**Status:** ready-for-agent

- [ ] `PUT /api/backup-jobs/:id/upload` (authenticated via **Backup Key**) validates an active, **Project**-owned **Backup Job** bound to an `active` `local` **Storage Target**, accepts a basename `file_name`, moves `triggered` jobs to `in_progress` with lease initialization, and streams the payload to `<project_id>/<job_id>/<file_name>` under `realpath` containment.
- [ ] Streaming upload computes `bytes_uploaded` and `sha256` server-side, removes partial files on aborted or failed transfers, and pairs cleanly with `/result` confirmation.
- [ ] `GET /api/storage-targets/:id/credentials` does not leak raw host `local_path` values for `local` **Storage Target**s (directing `local` clients to `/upload`).
- [ ] Full and lean production container orchestration definitions mount a dedicated shared backup volume into both API backend and scheduler services.
- [ ] HTTP API tests verify `local` upload streaming, server-computed `bytes_uploaded` and `sha256`, aborted-stream cleanup, non-`local` and cross-**Project** rejections, and omitted `local_path` in `/credentials`.

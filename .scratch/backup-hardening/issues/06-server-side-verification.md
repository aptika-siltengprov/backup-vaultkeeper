# 06: Verify uploaded files server-side before confirming `success` and record SHA-256

**What to build:** A **Backup Job** cannot reach `success` on client say-so alone: completion requires a positive byte count (plus optional SHA-256 checksum) and automatically verifies the artifact on the **Storage Target**, marking missing, size-mismatched, or checksum-mismatched uploads as `failed`.

**Blocked by:** 05: Enforce job-bound Storage Target credentials and per-Project path isolation

**Status:** ready-for-agent

- [ ] An append-only migration adds a nullable `sha256` column to **Backup Job**s.
- [ ] `POST /api/backup-jobs/:id/result` when reporting success requires `bytes_uploaded > 0` and accepts an optional 64-character hex `sha256` digest.
- [ ] Completion executes **Backup File Verification** before confirming `success`: if the file does not exist, actual size mismatches `bytes_uploaded`, or checksum mismatches (when verified), the **Backup Job** transitions to `failed` with a clear error message and persists the verification failure record.
- [ ] `s3` **Backup File Verification** validates existence and exact byte size via `HeadObject` metadata without streaming entire objects; `local` verification checks exact size and compares computed SHA-256 when a checksum is present.
- [ ] Failed client-reported completions still transition cleanly to `failed` without running verification.
- [ ] HTTP API and driver tests cover missing/zero-byte rejections, verified `success`, missing-file/size-mismatch/checksum-mismatch `failed` downgrades across `s3` and `local`, and failed-report handling.

# 03: Require sha256 on Backup Job success and verify S3 SHA-256 digests

**What to build:** Enforce end-to-end SHA-256 integrity verification by requiring `sha256` on all new successful Backup Job completions (`POST /api/backup-jobs/:id/result`) and verifying S3 object digests during Backup File Verification (checking native S3 `ChecksumSHA256` metadata first and falling back to streaming `GetObject` hashing for S3-compatible providers), while keeping historical `sha256 = NULL` Backup Jobs verifiable by existence and size.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] `POST /api/backup-jobs/:id/result` rejects `status: 'success'` payloads that omit `sha256` or provide an invalid (non-64-hex) `sha256` with `400 Bad Request`.
- [ ] Automatic Backup File Verification on result reporting computes and compares SHA-256 for both `local` and `s3` Storage Targets, marking the Backup Job `failed` if the digest does not match.
- [ ] S3 Storage Driver `stat` requests `ChecksumMode: 'ENABLED'` on `HeadObject`; when `ChecksumSHA256` is returned, it converts the base64 digest to lowercase hex without downloading the object.
- [ ] When an S3-compatible provider does not return `ChecksumSHA256` on `HeadObject` and checksum verification is requested, the S3 Storage Driver falls back to streaming `GetObject` and hashing the stream with SHA-256.
- [ ] Manual and scheduled Backup File Verification (`verifyBackupFile`) continues to verify historical `success` Backup Jobs where `sha256` is `NULL` by existence and size without failing on the missing checksum.
- [ ] Client integration documentation reflects that `sha256` is required when reporting `status: 'success'`.
- [ ] Tests cover missing/invalid `sha256` rejection, S3 native `ChecksumSHA256` verification, S3 streaming `GetObject` fallback, checksum mismatch failure, and legacy `sha256 = NULL` backward compatibility.

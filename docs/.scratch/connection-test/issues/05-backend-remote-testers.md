# Backend — S3 + SFTP connection testers

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Implement both the S3 and SFTP connection testers. After this slice, all three target types (Local, S3, SFTP) perform real connectivity checks when the operator clicks Test Connection.

### S3 tester

**New dependency:** `@aws-sdk/client-s3` added to backend `package.json`.

`connection-testers/s3-tester.ts` — sole importer of `@aws-sdk/client-s3`. Creates an `S3Client` with:
- `forcePathStyle: true` (required for S3-compatible services like RustFS/MinIO)
- Target's endpoint, region, access key, secret key
- 10-second timeout via request handler config

Calls `HeadBucket` against the configured bucket. On success: `"Connected to S3 bucket '<bucket>'"`. On failure: human-readable error prefixed with `"S3: "` — mapped from the underlying error (connection refused, auth failure, bucket not found).

### SFTP tester

**New dependencies:** `ssh2` and `@types/ssh2` added to backend `package.json`.

`connection-testers/sftp-tester.ts` — sole importer of `ssh2`. Creates an SSH `Client` and:

1. Connects with target's host, port, and credentials. Uses `sftp_password` if set, otherwise `sftp_private_key`. 10-second `readyTimeout`. Host key verification disabled (accepts all — this is a testing tool).
2. Opens SFTP subsystem via `client.sftp()`.
3. Calls `sftp.stat(path)` to verify the configured remote path exists.
4. SSH connection and SFTP session always closed in a `finally` block (no resource leaks).

On success: `"Connected to SFTP path '<path>' on <host>:<port>"`. On failure: human-readable error prefixed with `"SFTP: "`.

Private key stored in DB is raw PEM text — `ssh2` accepts this directly in the `privateKey` connect option. No file I/O needed.

### Integration

Both testers wired into `connection-testers/index.ts` dispatcher, replacing the placeholders from slice 02. The service dispatch logic already routes by type — just needs the real implementations.

### Tests

- S3 unit: connection refused error (no service running — works without Docker)
- S3 unit: invalid endpoint error
- SFTP unit: connection refused error (no service running — works without Docker)
- Manual verification against Docker Compose: S3 success/bad creds/missing bucket, SFTP password auth/key auth/bad password/missing path (documented, not in CI)

## Acceptance criteria

- [ ] `@aws-sdk/client-s3` installed
- [ ] `connection-testers/s3-tester.ts` implements HeadBucket with `forcePathStyle: true` and 10s timeout
- [ ] `ssh2` and `@types/ssh2` installed
- [ ] `connection-testers/sftp-tester.ts` implements SSH connect + SFTP stat with 10s timeout
- [ ] SFTP tester supports both password auth (`sftp_password`) and key auth (`sftp_private_key`)
- [ ] SSH connection and SFTP session always closed in `finally` block
- [ ] Host key verification disabled for testing
- [ ] Both testers wired into dispatcher (replace placeholders)
- [ ] Error messages human-readable with type prefix (`"S3: "`, `"SFTP: "`)
- [ ] Unit tests cover connection refused for both testers
- [ ] Manual verification against Docker services documented

## Blocked by

- [02-local-tester-and-module-foundation](./02-local-tester-and-module-foundation.md)
- [03-backend-sftp-password](./03-backend-sftp-password.md)

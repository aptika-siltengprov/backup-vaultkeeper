Status: ready-for-agent

## What to build

Two credential security vulnerabilities — one in how storage secrets are stored, one in how SFTP connections are verified.

### Part A: Encrypt storage target secrets at rest

Storage target credentials (S3 access key, S3 secret key, SFTP password, SFTP private key) are stored as **plaintext** in the SQLite database. Meanwhile, the trigger token on the `apps` table already uses AES-256-GCM encryption via the existing `encryption.ts` module. This is an inconsistency — a database file leak exposes all storage credentials.

Fix: apply the same AES-256-GCM encryption pattern to all four storage target secret fields. The encryption key is derived from `BETTER_AUTH_SECRET` (already used for trigger tokens).

Changes needed:
- **Write path** (`createStorageTarget`, `updateStorageTarget`): encrypt secret fields before INSERT/UPDATE. When an update omits a secret (blank = preserve existing), read the existing encrypted value and keep it.
- **Read path** (`getStorageTargetById` with masking): decrypt before applying `maskSecret()`. The masked output stays the same for the operator.
- **Credential endpoint** (`getStorageTargetWithSecrets`): decrypt before returning raw secrets to the App.
- **Connection testers** (`s3-tester`, `sftp-tester`): decrypt credentials before passing to the SDK/SSH client.
- **Migration**: on startup, detect any plaintext values in existing rows and encrypt them in-place. A simple heuristic: if the value doesn't match the `iv:tag:ciphertext` hex format, it's plaintext and needs encryption.

### Part B: SFTP host key verification (Trust-On-First-Use)

The SFTP connection tester uses `hostVerifier: () => true`, which accepts any SSH host key without verification. This makes SFTP connection tests vulnerable to man-in-the-middle attacks — an attacker could intercept backup credentials and data.

Fix: implement a Trust-On-First-Use (TOFU) pattern:
- **First connection** to a host: accept the host key, store its fingerprint (SHA-256 hash) in the `storage_targets` table (new column: `sftp_host_fingerprint`).
- **Subsequent connections**: compare the presented host key fingerprint against the stored one. If they differ, fail the connection test with a clear warning: "Host key changed — possible MITM attack. Update the stored fingerprint to proceed."
- **Operator override**: add a way to update/reset the stored fingerprint (e.g., a "Trust new host key" action on the storage target detail page, or a flag on the test endpoint).

The `storage_targets` table needs a new `sftp_host_fingerprint TEXT` column (nullable, only populated for SFTP targets after a successful connection test).

### Tests

- Creating an S3 target: secret fields are encrypted in DB, decrypted for masking, decrypted for credential endpoint
- Creating an SFTP target: password and private key are encrypted in DB
- Updating a target with blank secrets: existing encrypted values are preserved
- Connection tester receives decrypted credentials
- Migration: existing plaintext values are encrypted on startup
- SFTP first connection: fingerprint stored
- SFTP repeat connection with same host: fingerprint matches, test succeeds
- SFTP connection with changed host key: fingerprint mismatch, test fails with warning
- SFTP fingerprint override: operator can update stored fingerprint

## Acceptance criteria

- [ ] S3 access key, S3 secret key, SFTP password, and SFTP private key are encrypted at rest using AES-256-GCM
- [ ] Masked read path (`getStorageTargetById`) produces the same masked output as before
- [ ] Credential endpoint (`getStorageTargetWithSecrets`) returns correctly decrypted raw secrets
- [ ] Connection testers receive decrypted credentials and function identically to before
- [ ] One-time migration encrypts existing plaintext values on startup
- [ ] Blank-secret update behavior (preserve existing) works with encrypted values
- [ ] SFTP tester stores host key fingerprint on first successful connection
- [ ] SFTP tester rejects connections when host key fingerprint has changed
- [ ] Operator can reset/update the stored SFTP host fingerprint
- [ ] `storage_targets` table has a new nullable `sftp_host_fingerprint TEXT` column
- [ ] All above scenarios covered by service and route tests

## Blocked by

None - can start immediately

Status: ready-for-agent

## What to build

Each App needs a Trigger Token so the monitoring system can authenticate outbound trigger requests to the App. This slice adds token generation, encrypted-at-rest storage, show-once semantics, and regeneration.

**Trigger Token generation**: when an App is created, generate a random prefixed token (e.g., `tr_` + 32 random hex chars). Store two values on the `apps` table:
- `trigger_token_hash` — SHA-256 hash of the plain token (same pattern as App Keys)
- `trigger_token_encrypted` — AES-256-GCM encrypted plain token, using `BETTER_AUTH_SECRET` as the key

The plain token is returned in the `createApp` response (shown once to the operator). The hash and encrypted value are stored in the DB. The plain token is never logged or returned again after creation.

**Encryption utilities**: build an `encryption.ts` module with `encrypt(plaintext, secret)` and `decrypt(ciphertext, secret)` using Node's built-in `crypto` module (AES-256-GCM with random IV). The key is derived from `BETTER_AUTH_SECRET` via scrypt or PBKDF2 to get a 32-byte key.

**Token validation**: a `validateTriggerToken(appId, plainToken)` function that hashes the incoming token and compares against the stored `trigger_token_hash`. Used by the trigger sender (in a later slice) to confirm the token before sending, and can be used by Apps for verification.

**Token decryption**: a `getDecryptedTriggerToken(appId)` function that reads `trigger_token_encrypted` from the DB and returns the plain token. Used by the trigger sender when constructing the outbound request.

**Regeneration**: a `regenerateTriggerToken(appId)` function that generates a new token, replaces the old hash and encrypted value, and returns the new plain token (shown once). Available from the App detail page.

**Soft-delete interaction**: when an App is soft-deleted, null out both `trigger_token_hash` and `trigger_token_encrypted` (same pattern as logo_path clearing).

**Database changes**: add `trigger_token_hash` (TEXT, nullable) and `trigger_token_encrypted` (TEXT, nullable) columns to the `apps` table.

**Service tests**: encryption round-trip (encrypt then decrypt returns original), token generation (correct prefix, hash matches), validation (correct token passes, wrong token fails), regeneration (old hash replaced, new token validates), soft-delete nulls token fields.

## Acceptance criteria

- [ ] `createApp` generates a trigger token, stores hash + encrypted value, and returns the plain token in the response
- [ ] The plain token has a `tr_` prefix followed by 32 random hex characters
- [ ] `encrypt` and `decrypt` utilities round-trip correctly using `BETTER_AUTH_SECRET`
- [ ] `validateTriggerToken` returns true for the correct token and false for an incorrect one
- [ ] `getDecryptedTriggerToken` returns the plain token from the encrypted DB value
- [ ] `regenerateTriggerToken` replaces the old token and returns the new plain token
- [ ] Soft-deleting an App nulls out both trigger token columns
- [ ] All functions have unit tests following the pattern in `app-keys-service.test.ts`
- [ ] `apps` table has `trigger_token_hash` and `trigger_token_encrypted` columns (nullable TEXT)

## Blocked by

- `01-backup-jobs-table-and-core-service`

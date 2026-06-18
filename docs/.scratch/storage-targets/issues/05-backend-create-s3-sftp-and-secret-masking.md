# Backend — Create S3/SFTP targets + secret masking

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Extend the create endpoint to support S3 and SFTP types, and add secret masking to all API responses. After this slice, all three target types can be created and secrets are never exposed in plain form.

**Extend POST validation for S3:**
- `s3_endpoint`: required, valid URL
- `s3_bucket`: required, non-empty
- `s3_access_key`: required, non-empty
- `s3_secret_key`: required, non-empty
- `s3_region`: optional
- `s3_path`: optional (prefix within bucket)

**Extend POST validation for SFTP:**
- `sftp_host`: required, non-empty
- `sftp_port`: required, integer, 1–65535, default 22
- `sftp_username`: required, non-empty
- `sftp_private_key`: required, non-empty (full PEM content)
- `sftp_path`: required, non-empty

**Secret masking:** Add masking logic to the service layer, applied to all responses (list and future detail):
- `s3_access_key` → last 4 chars visible, rest masked (e.g., `"****XYZ"`)
- `s3_secret_key` → fully masked (e.g., `"••••••••"`)
- `sftp_private_key` → first line + truncation indicator (e.g., `"-----BEGIN OPENSSH PRIVATE KEY-----..."`)

Apply masking to the list endpoint response now (the detail endpoint in slice 07 will reuse the same function).

**List endpoint update:** `GET /api/storage-targets` now returns targets of all three types. Secret fields are masked (not omitted — changed from slice 01 where they were omitted because only local existed). Actually per the PRD, list omits secrets entirely. Keep that behavior: list response strips secret fields completely.

**Tests:**
- POST creates an S3 target with all required fields
- POST creates an SFTP target with all required fields
- POST with missing S3 fields returns validation error
- POST with missing SFTP fields returns validation error
- SFTP port defaults to 22 when omitted
- GET list returns all types, secrets omitted
- Name uniqueness enforced across all types

## Acceptance criteria

- [ ] POST creates S3 targets with type-conditional validation
- [ ] POST creates SFTP targets with type-conditional validation
- [ ] SFTP port defaults to 22
- [ ] Secret masking function exists and works for all three secret types
- [ ] GET list omits secret fields entirely
- [ ] Name uniqueness works across all types
- [ ] Backend integration tests pass

## Blocked by

- [03-backend-create-local-target](./03-backend-create-local-target.md)

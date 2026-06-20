# Frontend — SFTP password field

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Add the `sftpPassword` field to the frontend: types, mapper, form schema, form UI, and API client.

After this slice, the operator sees a "Password" input field in the SFTP section of the create/edit modal (above the existing Private Key textarea). The form validates that at least one of password or private key is provided on create. The password is included in create/update API payloads.

### Types

- `sftpPassword?: string` added to `SFTPStorageTarget` discriminated union
- `sftp_password?: string | null` added to the API response type
- `sftpPassword?: string` added to `StorageTargetFormData`

### Mapper

Storage target mapper handles `sftp_password` ↔ `sftpPassword` mapping (same snake_case/camelCase pattern as all other fields). Throws if `sftp_host` or `sftp_username` is missing (existing validations unchanged).

### Form schema

- `sftpPassword` field added (string, trimmed)
- SFTP validation updated: at least one of `sftpPassword` or `sftpPrivateKey` required on create (matching backend rule). Both optional on edit.

### Form UI (SFTP fields component)

- New `Input` field for password, rendered above the existing Private Key textarea
- Placeholder shows masked value on edit (e.g., `••••••••`) when existing password is set
- Field cleared on change (same pattern as other secret fields)

### API client

- `sftp_password` included in create payload when non-empty
- `sftp_password` included in update payload only when non-empty (blank = preserve existing, matching `sftp_private_key` pattern)

### Tests

- Mapper correctly maps `sftp_password` to `sftpPassword`
- Form schema validates at-least-one rule for SFTP auth
- API client includes `sftp_password` in create/update payloads when non-empty
- API client omits `sftp_password` from update payload when empty

## Acceptance criteria

- [ ] Password input renders in SFTP fields section above private key textarea
- [ ] Form requires at least one of password or private key on create
- [ ] Password included in API payloads when non-empty
- [ ] Password preserved on edit when left blank (not sent to API)
- [ ] Masked value shown as placeholder on edit when password exists
- [ ] Mapper, form schema, API client, and form component tests updated

## Blocked by

- [03-backend-sftp-password](./03-backend-sftp-password.md)

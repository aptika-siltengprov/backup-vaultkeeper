# Frontend — Create S3/SFTP targets + conditional fields

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Extend the create modal with a type selector and conditional field groups for all three types. After this slice, the operator can create any target type with proper secret inputs.

**Type selector:** Add a radio group or select dropdown (S3 / Local / SFTP) as the first field in the modal. Changing the type resets type-specific fields and shows the relevant field group.

**Conditional field groups:**
- **S3:** Endpoint (required), Region (optional), Bucket (required), Access Key (required, password-style input), Secret Key (required, password-style input), Path (optional)
- **Local:** Path (required) — already exists from slice 04
- **SFTP:** Host (required), Port (required, default 22), Username (required), Private Key (required, textarea for PEM content), Path (required)

**Type-conditional validation:** Form validates required fields based on selected type. S3 fields required when type=s3, SFTP fields when type=sftp, etc.

**Wire to existing modal:** Extend the modal from slice 04 — add type selector, conditional rendering, S3/SFTP field groups.

**Frontend service:** Update `create-storage-target.ts` to send all type-specific fields.

**Tests:**
- Type selector shows correct fields for each type
- Changing type resets type-specific fields
- S3 fields validate correctly (endpoint, bucket, access key, secret key required)
- SFTP fields validate correctly (host, username, private key, path required; port defaults to 22)
- Creating S3/SFTP targets works end-to-end
- Secret inputs use password-style masking

## Acceptance criteria

- [ ] Type selector renders first in the modal
- [ ] Conditional field groups show/hide based on selected type
- [ ] S3 fields: endpoint, region, bucket, access key, secret key, path
- [ ] SFTP fields: host, port, username, private key (textarea), path
- [ ] Type-conditional validation works
- [ ] Creating S3 and SFTP targets works end-to-end
- [ ] All specified tests pass

## Blocked by

- [04-frontend-create-local-target](./04-frontend-create-local-target.md)
- [05-backend-create-s3-sftp-and-secret-masking](./05-backend-create-s3-sftp-and-secret-masking.md)

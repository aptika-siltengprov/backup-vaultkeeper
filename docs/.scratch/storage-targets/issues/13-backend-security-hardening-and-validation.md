# Backend — Security hardening and input validation

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

Harden input validation in the Zod schemas and service layer to close security gaps found during code review. Three areas need attention:

**1. Restrict `s3_endpoint` to HTTP/HTTPS schemes**

The current validation uses `new URL(data.s3_endpoint)` which accepts any protocol — including `javascript:`, `data:`, and `ftp:`. This is a stored-XSS vector if the endpoint is ever rendered as a clickable link or used in a redirect. Both the create schema (`superRefine`) and update schema need to reject non-HTTP(S) URLs.

**2. Validate `local_path` is an absolute path**

`local_path` currently accepts any string, including relative paths like `../../etc/passwd`. While no file I/O happens yet (the backup ingest feature is future work), this becomes a path traversal risk when ingest is built. Validate that `local_path` starts with `/` on both create and update schemas.

**3. Validate `sftp_path` is non-empty and well-formed**

Same concern as `local_path` for the remote side. Validate `sftp_path` is a non-empty string on create (already required) and, when provided on update, is non-empty.

**4. Add type-conditional validation to the update schema**

The update schema (`storageTargetUpdateSchema`) has no `superRefine` — all fields are blindly optional. This means `PUT { "s3_endpoint": "" }` on an S3 target silently clears the endpoint, breaking the target's configuration. Add conditional validation that checks: when a required non-secret field for the target's current type is provided but empty/blank, reject it.

The service already fetches the current target before updating. Pass the current target's `type` to the validation step so the schema knows which fields to enforce. Alternatively, validate after fetching — either approach works.

**Tests:**
- Create with `s3_endpoint: "javascript:alert(1)"` → validation error
- Create with `s3_endpoint: "ftp://example.com"` → validation error
- Create with `s3_endpoint: "https://s3.example.com"` → passes
- Create with `local_path: "../../etc"` → validation error
- Create with `local_path: "/mnt/backups"` → passes
- Update S3 target with `s3_endpoint: ""` → validation error
- Update S3 target with `s3_endpoint: "https://new-endpoint.com"` → passes
- Update local target with `local_path: "relative/path"` → validation error

## Acceptance criteria

- [ ] `s3_endpoint` rejects non-HTTP(S) URL schemes on create and update
- [ ] `local_path` validated as absolute path on create and update
- [ ] `sftp_path` validated as non-empty on create (already works) and when provided on update
- [ ] Update schema rejects empty values for required non-secret fields of the target's current type
- [ ] All existing tests still pass
- [ ] New tests cover each validation rule

## Blocked by

None — can start immediately

# 03: Split-horizon s3_public_endpoint for S3 Upload Grants

**What to build:** Support an optional `s3_public_endpoint` on S3 Storage Targets so operators running split-horizon Docker deployments (such as bundled RustFS at an internal Docker hostname) can issue reachable presigned Upload Grants to external Project clients while keeping all backend S3 API calls and Connection Tests on the internal `s3_endpoint`. Expose the optional, clearable field in the Storage Target API and frontend create/edit modal.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Append-only database migration adds nullable `s3_public_endpoint` column to `storage_targets`.
- [ ] Storage Target create and update schemas accept optional/nullable `s3_public_endpoint`, validate it as an `http:` or `https:` URL when non-empty, and allow clearing it back to `null` on update.
- [ ] Storage Target list and detail API responses return `s3_public_endpoint` unmasked (consistent with `s3_endpoint`).
- [ ] Single-PUT `POST /api/backup-jobs/:id/upload-url` and Multipart Upload `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts` sign Upload Grants using `s3_public_endpoint ?? s3_endpoint`.
- [ ] All backend S3 control/data operations (`HeadBucket`, `HeadObject`, `GetObject`, `Create/Complete/AbortMultipartUpload`) and `Connection Test` continue using `s3_endpoint` and never hair-pin to `s3_public_endpoint`.
- [ ] The frontend S3 Storage Target create/edit modal includes an optional, clearable Public Endpoint input with helper text explaining that it is used for presigned Upload Grants and must not sit behind a path-rewriting proxy that breaks SigV4 signatures.
- [ ] Backend HTTP API tests verify CRUD validation/clearing, Upload Grant URL signing host selection, and `Connection Test` staying on `s3_endpoint`; frontend component tests verify entering, validating, and clearing `s3_public_endpoint`.

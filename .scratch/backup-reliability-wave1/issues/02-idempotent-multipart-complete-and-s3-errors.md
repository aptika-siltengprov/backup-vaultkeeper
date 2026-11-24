# 02: Idempotent Multipart Upload /complete and S3 400/404 error mapping

**What to build:** Make `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete` safe to retry across transient network failures and partial S3 completion races, and translate client-caused S3 4xx errors and missing S3 download objects into clean `400`/`404` responses instead of generic `500` errors. Document Multipart Upload `/complete` retry idempotency in `CLIENT.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Retrying `POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete` when the Multipart Upload is already `completed` returns `200 OK` with the stored `upload_id`, `file_path`, `etag`, and `bytes_uploaded` (without failing on open-state or lease checks).
- [ ] When the Multipart Upload is still `open` and S3 `CompleteMultipartUpload` returns `NoSuchUpload`, the manager probes `HeadObject` on the upload's object key: if the object exists, it marks the Multipart Upload `completed` with the object's normalized ETag and `ContentLength` and returns `200 OK`.
- [ ] When S3 returns `NoSuchUpload` and `HeadObject` returns `NotFound`/`NoSuchKey`, `/complete` returns `409 Conflict` with a clear message indicating the Multipart Upload no longer exists on S3.
- [ ] Client-caused S3 4xx errors during multipart completion (`EntityTooSmall`, `InvalidPart`, `InvalidPartOrder`, `MalformedXML`) are mapped to `400 Bad Request` operational errors instead of `500 Internal server error`.
- [ ] `GET /api/backup-jobs/:id/download` maps S3 `NoSuchKey`/`NotFound` errors to `404 Not Found` instead of `500 Internal server error`.
- [ ] `CLIENT.md` documents Multipart Upload `/complete` retry idempotency behavior.
- [ ] HTTP API tests against real SQLite (with mocked S3 client) cover already-completed `200 OK` replay, `NoSuchUpload` → `HeadObject` recovery, `NoSuchUpload` → `NotFound` `409 Conflict`, S3 4xx → `400 Bad Request`, and download `NoSuchKey` → `404 Not Found`.

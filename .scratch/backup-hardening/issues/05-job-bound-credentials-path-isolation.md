# 05: Enforce job-bound Storage Target credentials and per-Project path isolation

**What to build:** Backup clients can only fetch **Storage Target** credentials through an active, owned **Backup Job**, can only store and verify files inside `<project_id>/<job_id>/`, cannot escape `local` **Storage Target** directories via symlinks, and receive sanitized download headers.

**Blocked by:** 04: Add explicit self-reported `/start` lifecycle and retire `/report`

**Status:** ready-for-agent

- [ ] `GET /api/storage-targets/:id/credentials` requires `job_id` and rejects unless the **Backup Job** exists, belongs to the authenticated **Backup Key**'s active (unarchived) **Project**, is in `triggered` or `in_progress` status, matches `:id` on `storage_target_id`, and the **Storage Target** is `active` and enabled (`s3`). First access transitions a `triggered` job to `in_progress` and sets its lease.
- [ ] `POST /api/backup-jobs/:id/result` accepts only a basename `file_name` (rejecting path separators or traversal segments) and records canonical `file_path = <project_id>/<job_id>/<file_name>` server-side.
- [ ] `local` storage operations resolve canonical `realpath` paths for both the target root directory and target file before stating, reading, or writing, rejecting any symlink escape outside the base directory.
- [ ] Backup downloads sanitize the `Content-Disposition` filename.
- [ ] HTTP API and `local` driver tests verify every credential rejection case (omitted `job_id`, cross-**Project** job, terminal job, mismatched target, inactive target), basename rejection, cross-**Project** download/verification failure, header sanitization, and real filesystem symlink-escape rejection.

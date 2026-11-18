# 10: Disable SFTP Storage Targets cleanly and record ADRs 0016 & 0017

**What to build:** `sftp` **Storage Target**s are reversibly disabled across API, UI, and default Docker Compose startup while preserving historical records read-only, and architectural decisions for the SFTP pause and hardened lifecycle are recorded in ADRs.

**Blocked by:** 04: Add explicit self-reported `/start` lifecycle and retire `/report`; 08: Remove `callback_url` from outbound Triggers and rewrite client integration docs

**Status:** ready-for-agent

- [ ] A shared `ENABLED_STORAGE_TARGET_TYPES = ['s3', 'local']` constant gates **Storage Target** types on the backend and is exposed to the frontend via API.
- [ ] Create/update, **Connection Test**, `/start`, `/credentials`, outbound **Trigger**s, **Backup File Verification**, and downloads reject `sftp` **Storage Target**s with a clear `4xx` error; scheduled or manual verifications on legacy `sftp` jobs record `"SFTP disabled"` without opening an SFTP connection.
- [ ] Storage Targets UI disables `sftp` in the type picker and **Default Storage Target** selectors, renders a `Disabled` badge on existing `sftp` rows, blocks edit/test actions while keeping **Soft-delete** enabled, preserves historical jobs/verifications, and leaves existing **Default Storage Target** references untouched.
- [ ] The full Compose definition moves its `sftp` container behind an opt-in `sftp` profile.
- [ ] Record ADR-0016 (SFTP **Storage Target**s disabled pending hardening, cross-referencing ADR-0010 and listing host-key verification, SSRF checks on `sftp_host`, path isolation, and checksum verification as revisit criteria).
- [ ] Record ADR-0017 (Job-bound lifecycle and credentials, marking ADR-0008 and the callback-URL section of ADR-0009 as superseded in part by ADR-0017).
- [ ] HTTP API and frontend tests verify every SFTP rejection path, preserved historical views, **Soft-delete** behavior, disabled UI picker, and `Disabled` badge.

# 0016: Disable SFTP Storage Targets Pending Hardening

- **Status:** Accepted
- **Date:** 2026-11-19
- **Cross-references:** [ADR-0010](0010-accept-sftp-host-key-verification-risks.md)

## Context

SFTP Storage Targets currently lack several security and isolation controls required for production hardening:
- Host-key verification (previously accepted in ADR-0010) leaves connections vulnerable to MITM.
- No SSRF checks on `sftp_host` (allowing internal network probing).
- No per-project or per-job path isolation on the remote SFTP filesystem.
- No checksum verification for SFTP-stored backups.

## Decision

Reversibly disable `sftp` Storage Targets across the backend API (`ENABLED_STORAGE_TARGET_TYPES = ['s3', 'local']`), frontend UI (disabled type picker, `Disabled` badge, blocked edit/test actions), and default Docker Compose startup (`profiles: ["sftp"]`), while preserving historical `sftp` records, jobs, verifications, and soft-delete capability read-only.

## Revisit Criteria

SFTP Storage Targets may be re-enabled once all of the following are implemented:
1. Strict SSH host-key verification (pinned fingerprints or known_hosts).
2. SSRF validation on `sftp_host` blocking loopback, link-local, and private RFC1918/ULA ranges unless explicitly allowlisted.
3. Per-project / per-job path isolation on the SFTP target.
4. End-to-end checksum verification for SFTP backup files.

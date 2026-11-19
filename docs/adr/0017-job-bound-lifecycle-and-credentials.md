# 0017: Job-Bound Lifecycle and Credentials

- **Status:** Accepted
- **Date:** 2026-11-19
- **Supersedes (in part):** [ADR-0008](0008-two-step-credential-flow.md), [ADR-0009](0009-accepted-trigger-security-risks.md) (callback-URL section)

## Context

The original two-step credential flow (ADR-0008) and outbound trigger `callback_url` (ADR-0009) allowed client apps to fetch storage credentials without a strict job-bound lease, and relied on caller-supplied `callback_url` values.

## Decision

1. **Explicit `/start` lifecycle:** Client apps must call `POST /api/backup-jobs/start` (replacing the retired `/report` endpoint) to transition a job to `in_progress` with an initial lease and receive `job_id`, `storage_target_id`, and `path_prefix`.
2. **Job-bound credentials:** `GET /api/storage-targets/:id/credentials` requires `job_id` and binds credential access to an active, non-terminal job.
3. **No `callback_url` in outbound Triggers:** Outbound trigger payloads no longer include `callback_url`; client apps use their configured MeeAtWork base URL and documented endpoints.

## Consequences

- ADR-0008 is superseded in part by the `/start`-first, job-bound credential flow.
- The `callback_url` section of ADR-0009 is superseded.

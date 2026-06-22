# 0009. Accepted Backup Trigger Security Risks

**Date:** 2026-06-22
**Status:** Accepted

## Context

The backup trigger feature involves outbound HTTP requests from the monitoring system to self-hosted Apps, and inbound HTTP callbacks from those Apps reporting results. During code review, two security findings were identified that we have chosen not to fix, accepting their respective risks due to mitigating factors.

### 1. SSRF DNS Rebinding (TOCTOU)
The `ssrf-guard` service validates outbound App URLs by resolving their hostname (`dns.lookup`) and checking the IPs against a blocklist of private network ranges. After validation passes, `trigger-sender` calls `fetch(url)`.

Because `fetch` performs its own DNS resolution, a Time-of-Check to Time-of-Use (TOCTOU) gap exists. An attacker could register a domain, configure it to resolve to a public IP (passing the check), and then rapidly change the DNS record to point to an internal private IP (DNS rebinding) before the `fetch` occurs.

### 2. Callback URL Validation
When an App reports the result of a backup job (`POST /api/backup-jobs/:id/result`), the incoming request URL is not compared against the `callback_url` field stored when the job was created.

## Decision

We accept the risk of both findings and will not implement technical fixes at this time.

## Rationale

### SSRF DNS Rebinding
1. **Threat Model Limits:** The attacker must already have a compromised operator session to register the malicious App URL, or have tricked an operator into registering it.
2. **Payload Limits:** The outbound `fetch` sends a hardcoded JSON payload (`{"job_id": "...", "callback_url": "..."}`). It cannot be used to arbitrarily exploit internal services, only to send them this specific JSON.
3. **Implementation Complexity:** Eliminating the TOCTOU gap in Node.js requires replacing `fetch` with a custom `undici` Dispatcher or `http.request` that forces the connection to use the exact IP resolved during the check step. This adds significant complexity for a narrow edge case.

### Callback URL Validation
1. **Existing Mitigations:** A malicious App trying to report results for another App's job is stopped by:
   - **App Key Ownership:** The request must be authenticated with an App Key belonging to the App that owns the job.
   - **High Entropy IDs:** Job IDs are 256-bit random strings (`bk_` + 32 hex chars).
   - **State Machine:** Jobs cannot transition backwards or report success twice.
2. **Implementation Fragility:** Comparing the incoming request URL against the stored `callback_url` is notoriously fragile in self-hosted environments involving reverse proxies, TLS termination, or port mapping. The security gain is marginal compared to the operational friction.

## Consequences

- The `ssrf-guard` serves as defense-in-depth against accidental misconfiguration (e.g., an operator pasting a `localhost` URL), not as a hardened barrier against a determined attacker controlling DNS.
- The `callback_url` column in the `backup_jobs` table serves solely as an audit trail of what the monitoring system instructed the App to do, not as a security enforcement mechanism.

## Revisit When
- The system evolves into a multi-tenant SaaS where operators are untrusted users rather than the system owner. At that point, the SSRF guard must be hardened to pin the pre-resolved IP (e.g., using `undici` custom dispatchers).

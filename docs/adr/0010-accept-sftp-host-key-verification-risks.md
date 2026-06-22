# 0010. Accepted SFTP Connection Test Host Key Verification Risks

**Date:** 2026-06-23
**Status:** Accepted

## Context

The storage target connection tester for SFTP targets (`sftp-tester.ts`) uses `hostVerifier: () => true`, which accepts any SSH host key without verification. During a production-readiness review, it was proposed to implement a Trust-On-First-Use (TOFU) host key verification mechanism.

A TOFU implementation would require:
1. Creating a new nullable column `sftp_host_fingerprint TEXT` in the `storage_targets` table.
2. Saving the host key fingerprint on the first successful connection test.
3. Matching the fingerprint on subsequent connection tests, and rejecting connections if the host key changes.
4. Adding operator override capabilities (UX controls to reset or trust a new host key).

We have evaluated this proposal and decided to accept the security risk of `hostVerifier: () => true` for connection tests and not implement a TOFU mechanism.

## Decision

We accept the risk of not verifying SSH host keys during SFTP Connection Tests and will keep `hostVerifier: () => true`.

## Rationale

1. **Connection Test Boundary:** The Connection Test is explicitly defined in `CONTEXT.md` as an ephemeral, fire-and-forget reachability and credential check. It runs zero backup commands and sends no actual backup data. The SSH session is opened solely to run `sftp.stat(path)` and is immediately closed.
2. **Mitigated Payload/Threat Boundary:** The monitoring system itself does not perform actual backups. Actual backup jobs are executed on the App side (inbound and outbound via separate agents and applications configured by the operator). The App retrieves target credentials from the monitoring system and executes the SFTP transmission. The host key verification policy for actual backups is therefore a concern of the App's runtime environment, not the monitoring system's connection tester.
3. **Operational Friction:** A TOFU mechanism introduces operational overhead. In self-hosted setups, SFTP targets may use dynamic IPs, reside in containerized environments where host keys are regularly rotated, or undergo server migrations. Forcing manual operator intervention in the monitoring UI to reset fingerprints for a purely diagnostic "Test Connection" feature adds unnecessary UX complexity and false-positive failures.
4. **Consistency with SSRF/Callback Trust Model:** As documented in `ADR-0009`, this is a self-hosted tool where the operator owns and manages both the monitoring server and the storage targets. The network boundary is typically a private network, VPN, or localhost. An attacker capable of intercepting internal SSH traffic to perform a man-in-the-middle attack on a read-only ping test already has local network compromise, rendering the TOFU check inside this dashboard moot.

## Consequences

- The SFTP connection tester serves solely as a quick validation of host reachability and credential correctness.
- The monitoring system does not store or track SSH host key fingerprints.
- If dynamic or rotating host keys are used on SFTP storage targets, the connection tester will continue to function without interruption.

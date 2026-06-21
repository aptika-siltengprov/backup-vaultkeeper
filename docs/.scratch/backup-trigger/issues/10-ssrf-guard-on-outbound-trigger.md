Status: ready-for-agent

## What to build

The `trigger-sender` module makes an outbound HTTP POST to whatever URL is stored in the App's `url` field, sending a valid Trigger Token in the `Authorization` header. There is no validation of the target URL before the request is made. This creates an SSRF (Server-Side Request Forgery) vector: an operator (or an attacker with DB write access) could set an App URL to an internal network address, and the monitoring system would make a credentialed HTTP request to it.

This is the first outbound HTTP client in the codebase (noted in the PRD and ADR-0008). As the system grows, the attack surface grows with it.

**Fix**: add a URL validation step before the outbound fetch. Use a blocklist approach — reject URLs that resolve to private, loopback, or link-local IP ranges:

- `127.0.0.0/8` (loopback)
- `10.0.0.0/8` (private)
- `172.16.0.0/12` (private)
- `192.168.0.0/16` (private)
- `169.254.0.0/16` (link-local, includes AWS metadata `169.254.169.254`)
- `::1` (IPv6 loopback)
- `fc00::/7` (IPv6 unique local)
- `fe80::/10` (IPv6 link-local)

Implementation approach:
- Resolve the hostname to IP using `dns.lookup()` before making the fetch
- Check the resolved IP against the blocklist
- If the IP is in a blocked range, return a `TriggerResult` with `success: false` and an error message like "App URL resolves to a blocked network range"
- Perform the check in the `trigger-sender` module itself (or in `triggerBackupJob` before calling `sendTrigger` — implementer's choice)

Note: this is a defense-in-depth measure. The operator controls App URLs via the dashboard, so the threat model is a compromised operator session or direct DB manipulation. In development/test environments, localhost URLs are legitimate — the validation should be skippable via a config flag (e.g., `SSRF_CHECK_ENABLED=true` in production, default `false` in development) or by checking `config.isProd`.

Add tests:
- `trigger-sender` rejects URLs resolving to `127.0.0.1`
- `trigger-sender` rejects URLs resolving to `10.x.x.x`
- `trigger-sender` rejects URLs resolving to `169.254.169.254`
- `trigger-sender` allows URLs resolving to public IPs (mock DNS)
- `trigger-sender` allows all URLs when SSRF check is disabled (dev mode)

## Acceptance criteria

- [ ] `trigger-sender` (or `triggerBackupJob`) resolves the App URL hostname and blocks private/reserved IP ranges before making the outbound request
- [ ] Blocked requests return a `TriggerResult` with `success: false` and a descriptive error message
- [ ] The SSRF check is disabled in development/test environments via config (so localhost App URLs still work)
- [ ] The operator trigger route returns 502 with the SSRF error message when the check triggers
- [ ] Unit tests cover blocked IPs (loopback, private, link-local) and allowed IPs (public)
- [ ] Existing trigger-sender and route tests still pass

## Blocked by

None - can start immediately

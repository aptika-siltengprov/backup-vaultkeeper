# 05: Prevent OOM Crashes and Move Manual Scans to Async 202 With Polling

**What to build:** Eliminate container OOM risks from full npm packuments and parallel scans, and convert manual **Dependency Scans** to non-blocking async `202 Accepted` execution with 2-second UI polling so slow scans never hit Nginx's 60-second read timeout.

**Blocked by:** 04: Fix OSV Severity, Fixed-Version Selection, Registry Outage Handling, and Package Status UI

**Status:** ready-for-agent

- [ ] npm registry lookups request abbreviated metadata (`Accept: application/vnd.npm.install-v1+json`), default registry concurrency is reduced to `3`, and HTTP response bodies for registry and OSV calls enforce strict byte caps.
- [ ] Both Docker Compose configurations raise the `scheduler` container memory limit from `256M` to `512M`, and both Nginx configurations add a 5-minute `proxy_read_timeout` block for the manual scan endpoint as defense-in-depth.
- [ ] The backend enforces a global cap of 2 concurrent scans across all targets (failing fast with `429 Too Many Requests` when full) and applies a dedicated `20 req / 15 min` rate limiter to manual scan triggers.
- [ ] Triggering a manual **Dependency Scan** validates pre-flight checks, acquires a global scan slot, creates the `running` scan record, returns `202 Accepted` immediately with that scan record, and runs the scan asynchronously in the background (always releasing the slot in `finally`).
- [ ] The frontend tracks active scans per target using a `Set<number>` (allowing independent concurrent scan spinners), polls `/snapshot` every 2 seconds while `latestScan.status === 'running'`, stops polling on terminal state or unmount, shows a completion or failure toast, and refreshes targets + calls `router.invalidate()`.
- [ ] Backend HTTP/scanner tests and frontend hook/component tests verify the abbreviated npm header, response byte caps, `429` concurrency cap, `202 Accepted` contract, multi-target independent spinners, and 2-second polling lifecycle.

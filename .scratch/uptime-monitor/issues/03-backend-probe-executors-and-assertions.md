# 03: Backend — Probe Executors (http, tcp, dns, ssl), Assertions & SSRF Guard

**What to build:** Build the outbound probe execution engine for `http`, `tcp`, `dns`, and `ssl` **Monitor**s that enforces DNS-resolving SSRF protection on every connection, redirect hop, and retry, captures granular phase timings, and evaluates composable HTTP **Assertion**s in memory.

**Blocked by:** 01: Backend — Uptime Schema, Projects & Services CRUD API

**Status:** ready-for-agent

- [ ] Outbound probes for `http`, `tcp`, `dns`, and `ssl` validate targets against the DNS-resolving SSRF guard (blocking loopback `127.0.0.0/8` / `::1`, RFC1918 private ranges, link-local `169.254.0.0/16`, and cloud metadata endpoints) before initial connection, on every HTTP redirect hop (up to `http_max_redirects`), and on every retry.
- [ ] `http` probes support configurable methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`), custom headers, JSON/raw bodies, decrypted `bearer` / `api_key` / `basic` auth injection, TLS verification toggle, and phase timing capture (`dns_time_ms`, `tcp_time_ms`, `tls_time_ms`, `ttfb_ms`, `response_time_ms`, `response_size_bytes`).
- [ ] Composable HTTP **Assertion**s (`status_code` range matching, `keyword_present`, `keyword_absent`, `regex`, `header` match, and `jsonpath` operators `eq`, `neq`, `contains`, `gt`, `lt`, `exists`) are evaluated in memory and produce structured per-assertion pass/fail diagnostics without persisting the raw response body.
- [ ] `tcp` probes verify TCP handshake connectivity and measure connection latency; `dns` probes resolve the configured record type (`A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`) and optionally verify expected resolved values; `ssl` probes inspect the peer TLS certificate chain, calculate `ssl_days_remaining` and `ssl_expires_at`, and fail when expired or invalid.
- [ ] Failed probe attempts within a **Check Cycle** automatically retry up to `retry_attempts` times spaced by `retry_interval_ms` before returning the cycle's final outcome.
- [ ] Probe execution, assertion evaluation, redirect handling, retry behavior, and SSRF blocking are verified via automated tests.

# 04: Fix OSV Severity, Fixed-Version Selection, Registry Outage Handling, and Package Status UI

**What to build:** Ensure vulnerability severities, fixed versions, reference links, and outdated statuses are accurate even across Go/non-GHSA advisories and transient upstream outages, and stop mislabeling transitive or unchecked packages as `"Up to date"` in the UI.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] OSV enrichment parses standard CVSS v3/v4 vectors from top-level `severity[]` and `affected[].severity` when `database_specific.severity` is absent, and performs a bounded fallback lookup on the first `GHSA-*` or `CVE-*` alias when an advisory (such as `GO-*`) omits severity entirely.
- [ ] OSV fixed-version extraction filters to `SEMVER`/`ECOSYSTEM` ranges matching the package ecosystem, ignores Git commit SHAs, and selects the lowest fixed version strictly greater than the installed version.
- [ ] OSV advisory `reference_url` values are validated to use `http:` or `https:` schemes, falling back to the canonical `osv.dev` advisory URL otherwise.
- [ ] Registry and OSV detail clients distinguish `404` responses (tolerated for private/unpublished packages) from transient network, timeout, `429`, and `5xx` errors; a **Dependency Scan** fails (preserving the last-known-good snapshot) whenever 50% or more of direct-package registry lookups or matched OSV detail lookups fail transiently.
- [ ] The frontend packages table renders `"—"` whenever a package is transitive or has no checked latest version (`!isDirect || latestVersion === null`), reserving `"Up to date"` strictly for verified current direct dependencies.
- [ ] Backend scanner/OSV/registry tests and frontend table tests verify CVSS + alias fallback, range-aware fixed versions, unsafe reference URL fallback, ≥50% outage preservation of prior snapshots, `404` tolerance, and `"—"` vs. `"Up to date"` rendering.

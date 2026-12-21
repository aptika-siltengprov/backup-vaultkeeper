# 02: Go and PHP ecosystem support

**What to build:** Extend Dependency Tracking end-to-end to Go and PHP projects so operators can monitor `go` and `php` Dependency Targets alongside `node` targets using the same Project Dependencies tab, scan pipeline, and findings view—without installing Go, PHP, or Composer in the container.

**Blocked by:** 01: Local Node Dependency Target, manual scan, and Project Dependencies tab

**Status:** ready-for-agent

- [ ] Operators can select `go` or `php` (in addition to `node`) when creating or editing a Dependency Target, and filter targets by ecosystem in the Project Dependencies tab.
- [ ] Go Dependency Scans parse `go.mod` (direct dependencies) and `go.sum` (locked/transitive modules), query the public Go module proxy (`proxy.golang.org`) for latest versions, classify SemVer updates (`major`/`minor`/`patch`), and query OSV.dev (`Go` ecosystem) for vulnerabilities across direct and transitive modules.
- [ ] PHP Dependency Scans parse `composer.json` (direct `require` and `require-dev`, excluding platform entries such as `php` and `ext-*`) and `composer.lock` (locked/transitive packages), query Packagist for latest versions, label `require-dev` packages as `dev`, classify SemVer updates, and query OSV.dev (`Packagist` ecosystem) for vulnerabilities across direct and transitive packages.
- [ ] When a lockfile (`go.sum` or `composer.lock`) is absent, the scan falls back cleanly to direct dependencies from `go.mod` or `composer.json` without failing.
- [ ] Project Dependencies tab displays clear ecosystem badges (`Go`, `PHP`, `Node`) and surfaces Go and PHP outdated packages and vulnerability details (advisory ID, severity, fixed version, summary, reference link) consistently.
- [ ] Backend scan tests against real Go and PHP fixture directories (with stubbed HTTP registry and OSV.dev responses) and frontend UI tests for ecosystem selection and rendering pass.

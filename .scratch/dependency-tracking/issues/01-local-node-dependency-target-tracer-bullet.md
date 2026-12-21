# 01: Local Node Dependency Target, manual scan, and Project Dependencies tab

**What to build:** Establish the end-to-end vertical spine for Dependency Tracking on a Project. Operators can configure one or more local-path Node Dependency Targets on a Project (validated against operator-configured allowed local roots), trigger a manual Dependency Scan that parses `package.json` and any supported Node lockfile (`package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock`), checks direct dependencies against the public npm registry for SemVer updates (`major`, `minor`, `patch`), and checks direct and transitive dependencies against OSV.dev for known vulnerabilities. Results persist as an atomic latest snapshot alongside a compact scan history log, and are displayed in a new Dependencies tab on the Project detail page with filtering and error visibility.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Operators can create, list, edit, and delete multiple local-path Node Dependency Targets on a Project (including an optional subdirectory path for monorepos), with dual backend/frontend Zod validation.
- [ ] Local-path targets are rejected if `DEPENDENCY_LOCAL_ROOTS` is unset or if the resolved path + subdirectory escapes the configured allowed roots.
- [ ] Triggering a manual Dependency Scan parses `package.json` plus `package-lock.json`, `pnpm-lock.yaml`, or `yarn.lock` (falling back to `package.json`-only when no lockfile exists), classifies outdated direct dependencies as `major`, `minor`, or `patch` (skipping prereleases unless already on one, and labeling dev dependencies as `dev`), and queries OSV.dev in batch for vulnerabilities across direct and transitive dependencies.
- [ ] A successful scan atomically replaces the target's latest package and vulnerability snapshot and appends a scan history entry; a failed scan records the failure and error message in scan history without erasing the last successful snapshot.
- [ ] Archiving a Project makes its Dependencies tab read-only / pauses active usage, and Permanent Delete cascades and removes all associated Dependency Targets, Dependency Scans, packages, and vulnerabilities.
- [ ] The Project detail page includes a Dependencies tab where operators can manage local Node targets, click "Scan now", filter packages/vulnerabilities (by severity, update type, `dev` vs. runtime, and search), and inspect recent scan history and errors.
- [ ] End-to-end backend HTTP/SQLite tests (including auth `401`, traversal rejection, archive/delete cascade, and real fixture directories with stubbed `fetch`) and frontend UI tests pass.

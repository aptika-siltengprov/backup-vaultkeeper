# 04: Git-backed Dependency Targets with shallow sparse checkout

**What to build:** Enable operators to configure Git-backed Dependency Targets on any Project—supporting both public repositories and private repositories authenticated via a reusable Git Credential—fetching only manifest and lockfiles via shallow sparse checkout and recording the resolved commit SHA on every Dependency Scan.

**Blocked by:** 03: Reusable Git Credentials with encryption and Secret Masking

**Status:** ready-for-agent

- [ ] The backend production container includes `git` so Git-backed Dependency Scans work out of the box in Docker deployments.
- [ ] Operators can create and edit `git`-sourced Dependency Targets with a repository URL, optional branch or ref (defaulting to the remote repository's `HEAD` default branch), optional subdirectory path, ecosystem, and optional Git Credential selection.
- [ ] Git target URLs respect `SSRF_GUARD_ENABLED`, rejecting blocked internal/private network destinations when SSRF protection is enabled.
- [ ] Executing a Dependency Scan on a Git target performs a shallow sparse checkout (`--depth=1 --filter=blob:none --no-checkout`) retrieving only the ecosystem's manifest and lockfiles, injects HTTPS PAT credentials without leaking secrets into URLs or logs, records the resolved commit SHA on the Dependency Scan, and always removes the temporary checkout directory afterward.
- [ ] Deleting a Git Credential that is currently referenced by one or more Dependency Targets is blocked with a `409` conflict response explaining which targets still use it.
- [ ] The Project Dependencies tab supports switching between Git and Local Path sources in the target form (selecting a Git Credential when needed) and displays repository info, branch/ref, and the scanned commit SHA in target details and scan history.
- [ ] Backend tests (using the injectable Git source fetcher seam for default `HEAD`, explicit branch, PAT auth, SSRF rejection, failure snapshot preservation, and `409` delete-in-use protection) and frontend UI tests pass.

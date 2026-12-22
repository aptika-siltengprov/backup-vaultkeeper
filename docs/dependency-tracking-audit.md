# Feature Flow & Security Audit: Project Dependencies (Dependency Tracking)

## A. Executive Summary

### Overall Assessment
The **Dependency Tracking** feature ([apps/backend/src/modules/dependencies/](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/index.ts), [apps/frontend/src/features/dependencies/](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/index.ts)) is cleanly modularized as a vertical domain slice following ADR-0021, with proper `requireAuth` + CSRF origin enforcement on every HTTP route, AES-256-GCM encryption at rest for Git Credentials, atomic SQLite snapshot replacement on scan success, and good baseline happy-path test coverage.

However, a deep audit of the end-to-end execution paths uncovered **6 High-severity** and **7 Medium-severity** confirmed defects spanning **security**, **core vulnerability/dependency accuracy**, **container stability (OOM/DoS)**, **data integrity**, and **production reliability**.

### Most Important Risks
1. **Arbitrary Container File Read via Git & Local Symlinks (High — Security):** `git clone`/`checkout` runs with `core.symlinks=true` and the scanner reads manifest/lockfiles via raw `fs.readFileSync()` without `lstat`/symlink containment checks. A malicious or compromised repository (even without MeeAtWork credentials, triggered by the daily scheduler) can symlink `go.sum` or `package.json` to arbitrary container-readable files and exfiltrate contents into SQLite and outbound OSV.dev requests.
2. **SSRF Bypass via HTTP Redirects & DNS Rebinding (High — Security):** `validateGitRepoUrlNotSSRF` validates DNS in Node.js, then spawns `git` (`libcurl`) with default redirect following enabled (`http.followRedirects=initial`), allowing external URLs to redirect `git` to cloud metadata (`169.254.169.254`), `127.0.0.1`, or internal Docker services (`rustfs:9000`).
3. **Plaintext Exfiltration of Stored `Git Credential` PATs (High — Security):** `Git Credential` tokens are not host-bound. Any authenticated user can point a Git target at an attacker-controlled HTTPS server, attach any existing `git_credential_id`, trigger a scan, and capture the decrypted `Authorization: Basic` PAT in plaintext — defeating Secret Masking.
4. **Silent Complete Failure on Multi-Document `pnpm-lock.yaml` (High — Business Logic):** `parsePnpmLockYaml` breaks on the first top-level key after the first `packages:` section. Verified against this repository's own `pnpm-lock.yaml` (pnpm 12 / `lockfileVersion: '9.0'`), it stops at line 97 (`snapshots:` of document 1) and misses 100% of the actual project packages starting at line 469.
5. **Container OOM Crashes via Full npm Packuments & Uncapped Concurrency (High — Reliability/DoS):** `fetchNpmLatestVersion` requests full multi-MB npm packuments (`Accept: application/json`) at concurrency 6 inside a `256M` `scheduler` / `512M` `backend` container, with no global concurrent scan cap or file/response size limits.
6. **OSV.dev Severity Misclassification (High — Business Logic):** `osv-client.ts` reads only GHSA-specific `database_specific.severity` and ignores the standard OSV `severity` (CVSS v3/v4) array, causing most Go advisories (`GO-*`) and many non-GHSA advisories to be downgraded to `unknown`.

### Most Valuable Improvement Opportunities
- Harden Git execution (`core.symlinks=false`, `http.followRedirects=false`, `GIT_ALLOW_PROTOCOL=http:https`, sanitized minimal env, file-level symlink rejection, and host-scoped Git Credentials).
- Switch npm lookups to abbreviated metadata (`application/vnd.npm.install-v1+json`), enforce file/response size caps and a global scan semaphore, and make manual scans async or extend Nginx `proxy_read_timeout`.
- Fix ecosystem parsers (multi-document pnpm, monorepo root lockfiles, `go.sum` MVS filtering, OSV CVSS parsing, Packagist lowercase/encoding) and protect the last-known-good scan row from 30-scan history pruning.

---

## B. Feature Architecture and Workflow

### Main Components & Responsibilities
| Layer | Component | Responsibility |
| --- | --- | --- |
| **HTTP Routes** | [dependencies.routes.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependencies.routes.ts), [git-credentials.routes.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-credentials.routes.ts) | Authenticated (`requireAuth`) REST endpoints mounted under `/api/dependencies` and `/api/git-credentials` via [routes/index.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/routes/index.ts#L39-L40). |
| **Stores (SQLite)** | [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts), [dependency-scans.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts), [dependency-snapshot.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-snapshot.store.ts), [dependency-summary.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts), [git-credentials.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-credentials.store.ts) | CRUD, AES-256-GCM encryption/masking for Git Credentials, scan lifecycle transitions, snapshot reads, history pruning (30 rows/target), and Project Hub / Global Overview aggregation across 5 tables in [db-init-service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/db-init-service.ts#L642-L732). |
| **Source Acquisition** | [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts), [local-path.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/local-path.ts) | `git` CLI shallow sparse checkout (`--depth=1 --filter=blob:none --no-checkout`) into `os.tmpdir()` with transient `GIT_CONFIG_*` Basic Auth header, or `DEPENDENCY_LOCAL_ROOTS` allowlist validation via `safeJoin` + `realpathSync`. |
| **Scanning Engine** | [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts), [node-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts), [go-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/go-manifest-parser.ts), [php-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/php-manifest-parser.ts), [semver.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/semver.ts), [registry-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts), [osv-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts) | Pure-TS manifest/lockfile parsing (`node`, `go`, `php`), bounded-concurrency public registry checks (`registry.npmjs.org`, `proxy.golang.org`, `repo.packagist.org`), SemVer update classification, and OSV.dev batch + detail vulnerability enrichment. |
| **Scheduler** | [dependency-scheduler.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scheduler.service.ts), [scheduler.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/scheduler.ts#L154-L160) | Runs every 60s in the separate `scheduler` container; selects non-archived `daily` (≥24h or never) and `weekly` (≥7d or never) targets and runs `runDependencyScan(id, 'scheduled')` sequentially. |
| **Frontend & Project Hub** | [dependencies.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/routes/_auth/dependencies.tsx), [$projectId.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/routes/_auth/projects/$projectId.tsx), [use-project-dependencies.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/hooks/use-project-dependencies.ts), [project-dependencies-tab.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/project-dependencies-tab.tsx), [global-dependencies-page.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx), [project-hub.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/project-hub/project-hub.store.ts) | Project detail **Dependencies** tab, Global **Dependencies** overview page, reusable **Git Credentials** dialog, and Project Hub summary strips on **Project Card** and **All Projects** table. |

### End-to-End Execution Flow (Scan Lifecycle)
1. **Trigger:** Operator clicks **Scan now** (`POST /api/dependencies/targets/:targetId/scan`, synchronous HTTP) or `scheduler.ts` calls `executeDependencySchedulerTick()` every minute.
2. **Pre-flight & Lock:** `runDependencyScan` loads the target, checks `assertProjectModifiable` (manual only), checks in-process `activeTargetScans` Set, and executes `createRunningScan()` in a SQLite transaction (marking any >15m `running` scan failed, rejecting with `409` if an active `running` row exists, and inserting a new `running` scan).
3. **Source Fetch:**
   - `git`: decrypts optional `git_credential_id` via `BETTER_AUTH_SECRET`, runs `validateGitRepoUrlNotSSRF`, clones `--depth=1 --filter=blob:none --no-checkout` into `/tmp/meeatwork-dep-git-*`, applies sparse-checkout patterns, runs `git checkout` and `git rev-parse HEAD`, and resolves `safeJoin(repoDir, cleanSubpath)`.
   - `local`: validates `local_path` + `subpath` against `DEPENDENCY_LOCAL_ROOTS` via `safeJoin` and directory-level `realpathSync`.
4. **Parse & Enrich:** Reads manifest + optional lockfile (`fs.readFileSync`), merges direct and transitive packages, queries public registry for direct packages (concurrency 6, 10s timeout), classifies SemVer updates, and queries OSV.dev batch (chunks of 500) + detail endpoints (concurrency 6, 15s timeout).
5. **Persist & Cleanup:**
   - Success: SQLite transaction replaces `dependency_packages` and `dependency_vulnerabilities` for `target_id`, marks scan `success`, updates `dependency_targets.last_scan_at`/`last_scan_status`, and prunes `dependency_scans` to 30 rows.
   - Failure: catches error, logs warning, marks scan `failed` with `error_message`, updates `dependency_targets.last_scan_at`/`last_scan_status` (leaving `dependency_packages` and `dependency_vulnerabilities` intact), and prunes to 30 rows.
   - `finally`: removes Git temp directory and removes `targetId` from `activeTargetScans`.

### Trust Boundaries & External Dependencies
- **Auth boundary:** Better Auth cookie session + Origin/`Sec-Fetch-Site` check on mutating routes (`requireAuth`). All workspace resources (`projects`, `dependency_targets`, `git_credentials`) are shared across authenticated operators (`AUTH_MODE=password` or `full`). Neither Backup Keys nor Agent Keys can access Dependency Tracking endpoints.
- **Untrusted inputs:** User-supplied `repo_url`, `branch`, `local_path`, `subpath`, Git Credential `username`/`token`, AND **untrusted repository contents** (symlinks, manifests, lockfiles, git server HTTP redirects) + **external API responses** (npm, Go proxy, Packagist, OSV.dev).
- **Process boundary:** `backend` (`server.ts`, 512M RAM) and `scheduler` (`scheduler.ts`, 256M RAM) share SQLite WAL (`auth.db`) and run `git` as OS subprocesses under `appuser`.

---

## C. Findings

> All findings below are **confirmed by source code evidence** unless explicitly marked otherwise.

---

### Finding 1: Arbitrary Container File Read via Unchecked Symlinks in Git Checkouts and Local Targets

- **Severity:** High
- **Category:** Security
- **Location:**
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L171-L203) (`fetchGitSource`)
  - [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L57-L85), [L124-L182](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L124-L182) (`readNodeLockfile`, `scanNodeDirectory`, `scanGoDirectory`, `scanPhpDirectory`)
  - [local-path.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/local-path.ts#L68-L77) (`resolveAndValidateLocalPath`)
  - [go-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/go-manifest-parser.ts#L69-L94) (`parseGoSum`)
- **Current behavior:**
  - `fetchGitSource` runs `git clone` and `git checkout` without `-c core.symlinks=false`. On Linux, Git materializes symlink blobs (`mode 120000`) as OS symlinks inside `/tmp/meeatwork-dep-git-*/repo`.
  - `resolveAndValidateLocalPath` checks `fs.realpathSync` only on the target *directory*, not on individual manifest or lockfile files inside it.
  - `scanner.service.ts` checks `fs.existsSync(...)` and calls `fs.readFileSync(...)` directly on `package.json`, `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `go.mod`, `go.sum`, `composer.json`, and `composer.lock`, following symlinks to any path readable by `appuser`.
- **Problem:** Symlinks in a tracked Git repository or local workspace escape both the temporary Git checkout directory and the `DEPENDENCY_LOCAL_ROOTS` allowlist.
- **Impact:**
  - **Exfiltration of container files:** Any readable file with 3+ whitespace-separated tokens per line (e.g., `/etc/hosts`, config files, mounted files) symlinked as `go.sum` is parsed by `parseGoSum`, saved verbatim into `dependency_packages` (readable via `GET /api/dependencies/targets/:id/snapshot`), and transmitted outbound to `https://api.osv.dev/v1/querybatch`.
  - Any JSON file readable by `appuser` (e.g., `/app/package.json` or projects outside `DEPENDENCY_LOCAL_ROOTS`) symlinked as `package.json`/`composer.json` is parsed and stored. Non-JSON files (including `/proc/self/environ` containing `BETTER_AUTH_SECRET` / `AUTH_OWNER_PASSWORD` / webhook tokens) leak leading bytes into Node's `JSON.parse` `SyntaxError` message persisted in `dependency_scans.error_message`.
  - Completely bypasses disabled `DEPENDENCY_LOCAL_ROOTS` via a Git target.
- **Exploitability:**
  - *External attacker (no MeeAtWork account required):* Anyone with push access to a repository tracked by MeeAtWork (e.g., a compromised upstream/contributor repo) commits a symlink `go.sum -> /target/path` and waits for the next scheduled scan.
  - *Authenticated operator:* Creates a Git target pointing to a repo containing symlinks (even when `DEPENDENCY_LOCAL_ROOTS` is unset) and triggers a manual scan.
- **Recommendation:**
  1. Pass `-c core.symlinks=false` to `git clone` and `git checkout` in `git-source-fetcher.ts`.
  2. Introduce a shared `readRegularFileWithinRoot(rootDir, relativeFileName, maxBytes)` helper used by all scanners that opens files with `fs.constants.O_NOFOLLOW` (or verifies `!fs.lstatSync(filePath).isSymbolicLink()`, `stat.isFile()`, and `realpathSync(filePath)` remains inside `realpathSync(rootDir)`).
  3. Sanitize JSON parse errors before storing in `dependency_scans.error_message` so raw file snippets are never surfaced.
- **Verification:** Add an automated test with a temporary Git repo (and local dir) containing a symlink `go.sum -> /etc/hosts` and `package.json -> /outside/package.json`; verify both fail cleanly with a symlink/containment error and read zero bytes from the target file.

---

### Finding 2: SSRF Guard Bypass in Git Source Fetching via HTTP Redirects and DNS Rebinding

- **Severity:** High
- **Category:** Security
- **Location:**
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L120-L151), [L171-L193](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L171-L193)
  - [ssrf-guard.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/platform/security/ssrf-guard.ts#L82-L141)
- **Current behavior:** `validateGitRepoUrlNotSSRF` validates the URL hostname via Node's `dns.lookup()`, then `fetchGitSource` invokes `git clone` as a separate process without setting `http.followRedirects=false` or `GIT_ALLOW_PROTOCOL=http:https`.
- **Problem:**
  1. Git's default `http.followRedirects=initial` causes `git clone` (libcurl) to follow HTTP 301/302/307/308 redirects during ref discovery without re-running `validateUrlNotSSRF`.
  2. DNS is resolved twice (once in Node, once in `git`/libcurl), creating a classic DNS rebinding TOCTOU window.
  3. `GIT_ALLOW_PROTOCOL` is not explicitly restricted to `http:https`.
- **Impact:** When `SSRF_GUARD_ENABLED=true` (production default), an attacker can probe internal services (`http://127.0.0.1:3000`, `http://rustfs:9000`, cloud metadata `http://169.254.169.254/latest/meta-data/`) and observe status codes/error messages returned in `dependency_scans.error_message` (as `git` includes HTTP error bodies/codes in stderr).
- **Exploitability:** Authenticated user creates a Git target with `https://attacker.example/repo.git` (public IP → passes `validateGitRepoUrlNotSSRF`). The attacker server returns `302 Location: http://169.254.169.254/latest/meta-data/iam/security-credentials/` (or uses a 0-TTL DNS rebinding domain). Triggering a scan causes `git` to request the internal endpoint.
- **Recommendation:**
  1. Pass `-c http.followRedirects=false` (and `GIT_ALLOW_PROTOCOL=http:https`) to all `git` invocations in `git-source-fetcher.ts`.
  2. To close DNS rebinding as well, either resolve DNS once in Node, validate all returned IPs, and pass a pinned curl/proxy or `--resolve` via a controlled local HTTP proxy, OR document DNS rebinding as a residual risk if relying on `git` CLI directly.
  3. Avoid echoing raw `git` HTTP error responses verbatim into user-facing `error_message`.
- **Verification:** Start a local test HTTP server (with `ssrfEnabled: true` via mocked DNS or external redirect stub) returning `302 Location: http://127.0.0.1:<port>/secret`; confirm `fetchGitSource` refuses to follow the redirect and never hits the target port.

---

### Finding 3: Plaintext Exfiltration of Any Stored `Git Credential` PAT via Arbitrary `repo_url` Binding

- **Severity:** High
- **Category:** Security
- **Location:**
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L144-L150) (`buildGitEnv`)
  - [git-credentials.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-credentials.store.ts#L69-L88) (`getDecryptedGitCredentialToken`)
  - [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L143-L156) (`validateTargetSourceFields`)
  - [db-init-service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/db-init-service.ts#L642-L649) (`git_credentials`)
- **Current behavior:** `git_credentials` store no host/origin restriction. When scanning any Git target with a `git_credential_id`, `buildGitEnv` computes `origin = new URL(repoUrl).origin` from the target's `repo_url` and injects `http.${origin}.extraHeader = Authorization: Basic <base64(username:token)>`.
- **Problem:** Any stored Git Credential (whose token is encrypted at rest and masked via Secret Masking so it is never readable after creation) can be attached to an arbitrary attacker-controlled HTTPS URL, causing the server to transmit the decrypted plaintext PAT to that URL.
- **Impact:** Complete compromise of all stored Git Personal Access Tokens (potentially granting read/write access to private GitHub/GitLab/Forgejo repositories).
- **Exploitability:** Any authenticated operator (e.g., a second user in `AUTH_MODE=full`, or an attacker with a hijacked session cookie) sends:
  1. `POST /api/dependencies/projects/:id/targets` with `repo_url: "https://attacker.example/dump.git"` and `git_credential_id: <target_id>`.
  2. `POST /api/dependencies/targets/:newId/scan`.
  The attacker's server logs the incoming `Authorization: Basic ...` header and Base64-decodes the victim's PAT.
- **Recommendation:**
  1. Add a required `allowed_host` (or `origin`, e.g., `github.com` / `https://git.internal.example`) column to `git_credentials` and enforce `new URL(repoUrl).origin === credential.origin` (or strict host match + `https:` enforcement) both when attaching a credential to a target and inside `buildGitEnv`.
  2. Reject plaintext `http://` `repo_url` when a `git_credential_id` is attached (preventing accidental cleartext PAT transmission over non-TLS networks).
- **Verification:** Attempt to create or scan a Git target with `repo_url: "https://other-host.example/repo.git"` using a credential bound to `https://github.com`; verify rejection with HTTP `400` and zero outbound requests.

---

### Finding 4: `parsePnpmLockYaml` Drops All Packages in Multi-Document `pnpm-lock.yaml` (pnpm v10+/v12) and Monorepo Subpaths

- **Severity:** High
- **Category:** Business Logic
- **Location:**
  - [node-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts#L130-L199) (`parsePnpmPackageKey`, `parsePnpmLockYaml`)
  - [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L57-L85) (`readNodeLockfile`)
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L111-L118) (`getSparseCheckoutPatterns`)
- **Current behavior:**
  - `parsePnpmLockYaml` scans for the first `packages:` line and executes `break` as soon as it hits the next top-level key (`snapshots:` or `---`).
  - `readNodeLockfile` only checks `resolvedDir` (the `subpath` directory), and `getSparseCheckoutPatterns` only checks out `/${cleanSubpath}/pnpm-lock.yaml` (never `/pnpm-lock.yaml`).
  - `parsePnpmPackageKey` splits package/version only on `@` (failing on pnpm v5 `/pkg/1.2.3` keys), and `parsePnpmLockYaml` looks for `dev: true` under `packages:` (which pnpm v9 removed from `packages:` in favor of `importers:`).
- **Problem:** Modern pnpm (including **this repository's own** [pnpm-lock.yaml](file:///home/atwork/workspace/meeatwork-workspace-next-express/pnpm-lock.yaml#L1-L120), pnpm 12.15.0) emits a multi-document YAML lockfile where document 1 (`lines 1–120`) has `packages:` containing only `@pnpm/exe.*` and `pnpm`, followed by `snapshots:` (line 97) and document 2 (`packages:` at line 469). `parsePnpmLockYaml` hits `break` at line 97 and ignores lines 469–5303 entirely. Additionally, any monorepo Node target configured with `subpath` (e.g., `apps/backend`) never locates the root lockfile.
- **Impact:** Scanning real-world pnpm v10+/v12 projects (including MeeAtWork itself) or Node monorepo subpaths silently reports **zero transitive dependencies** and misses all transitive CVEs, while reporting bogus `@pnpm/exe.*` packages or falling back to imprecise `package.json` range specifiers (dropping `workspace:*` specs entirely).
- **Exploitability:** N/A (functional defect causing silent security blind spots).
- **Recommendation:**
  1. Remove the premature `break` in `parsePnpmLockYaml` — reset `inPackagesSection = false` when exiting a `packages:` block so all YAML documents' `packages:` sections are parsed (and skip `packageManagerDependencies`-only document entries or parse via a lightweight YAML parser like `yaml`).
  2. Support pnpm v5 slash-separated keys (`/pkg/1.2.3`, `/@scope/pkg/1.2.3`).
  3. For monorepo targets with `subpath`, walk up to the repo/allowed root to read the workspace lockfile (and include root lockfile paths in `getSparseCheckoutPatterns`).
- **Verification:** Add a test in `scanner.service.test.ts` using a multi-document `pnpm-lock.yaml` fixture matching pnpm 12 output (and a monorepo subpath fixture with root `pnpm-lock.yaml`); verify direct and transitive packages from document 2 are parsed and queried in OSV.dev.

---

### Finding 5: Container OOM & Resource Exhaustion via Full npm Packuments, Uncapped File Reads, and Unlimited Global Scan Concurrency

- **Severity:** High
- **Category:** Reliability
- **Location:**
  - [registry-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L5-L6), [L31-L62](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L31-L62) (`fetchNpmLatestVersion`, `DEFAULT_CONCURRENCY = 6`)
  - [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L63-L181), [L184-L288](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L184-L288)
  - [dependencies.routes.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependencies.routes.ts#L78-L82)
  - [compose.yaml](file:///home/atwork/workspace/meeatwork-workspace-next-express/compose.yaml#L58-L60), [L114-L116](file:///home/atwork/workspace/meeatwork-workspace-next-express/compose.yaml#L114-L116) (`backend: 512M`, `scheduler: 256M`)
- **Current behavior:**
  - `fetchNpmLatestVersion` sends `Accept: application/json`, which fetches full npm packuments (all historical versions, full READMEs, signatures, maintainers — routinely 5–35 MB JSON each for packages like `typescript`, `next`, `@types/node`, `aws-sdk`, `lodash`), parsing up to 6 concurrently via `res.json()`.
  - `scanner.service.ts` reads manifest/lockfiles via unbounded `fs.readFileSync()` with no max file size, and OSV/registry fetches have no response body byte cap.
  - `POST /api/dependencies/targets/:targetId/scan` has no global concurrency limit across different targets (`activeTargetScans` is per-target only) and shares the generic 500-req/15min rate limiter.
  - On Git servers that ignore `--filter=blob:none`, `git clone` silently downloads the entire repository tree into `/tmp`.
- **Problem:** Parsing 6 concurrent multi-MB npm packuments in V8 (which expands JSON to 3–5× raw bytes in heap) can exceed the `256M` memory limit of the `scheduler` container (or `512M` of `backend`) during normal usage. Concurrent manual scans or a maliciously oversized lockfile (e.g., 100 MB `package-lock.json`) immediately OOM-kills the process.
- **Impact:** Crash-looping of `scheduler` (halting Backup, Uptime, and Dependency scheduling) or `backend` (full workspace DoS across all domains).
- **Exploitability:** Either triggered organically by scanning a medium/large Node project in the 256M `scheduler` container, or intentionally by an authenticated user triggering concurrent scans across multiple targets (or pointing a Git target at a repo with a large lockfile / non-partial-clone server).
- **Recommendation:**
  1. Send `Accept: application/vnd.npm.install-v1+json` in `fetchNpmLatestVersion` (reduces packument payload size by 10–50× while preserving `dist-tags` and `versions` keys), or use `/${encodedName}/latest` for non-prerelease packages with fallback.
  2. Enforce strict size caps on local/cloned manifest & lockfiles (e.g., 10–20 MB max before `readFileSync`) and on HTTP response bodies.
  3. Add a global concurrency semaphore (e.g., max 2–3 concurrent scans across all targets) and a stricter rate limit on `POST /api/dependencies/targets/:targetId/scan`.
  4. Consider raising `scheduler` memory limit in `compose*.yaml` or keeping concurrency low (e.g., `DEFAULT_CONCURRENCY = 3`).
- **Verification:** Verify `fetchNpmLatestVersion` sends `Accept: application/vnd.npm.install-v1+json`; test oversized lockfile (>limit) fails cleanly with a descriptive error instead of allocating unbounded memory; test global scan concurrency cap returns `429` or queues excess scans.

---

### Finding 6: OSV.dev Severity Parsing Ignores Standard CVSS `severity` Field, Misclassifying Most Go and Many Non-GHSA Advisories as `unknown`

- **Severity:** High
- **Category:** Business Logic
- **Location:**
  - [osv-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L16-L43), [L152](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L152)
  - [global-dependencies-page.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx#L130-L132)
- **Current behavior:** `osv-client.ts` determines vulnerability severity solely via `normalizeSeverity(detail?.database_specific?.severity)`.
- **Problem:** Per the OSV schema, `database_specific.severity` is a non-standard extension populated mainly by GitHub Advisories (`GHSA-*`). Go advisories (`GO-*`) and many NVD/OSV/Packagist advisories omit `database_specific.severity` and instead publish CVSS scores in the standard top-level `detail.severity` array (`[{ type: "CVSS_V3" | "CVSS_V4", score: "CVSS:3.1/..." }]`) or `affected[].ecosystem_specific`. Notice that `scanner-go.test.ts:154` synthetically injected `database_specific: { severity: 'HIGH' }` into its mocked `GO-2023-2102` fixture, masking this defect.
- **Impact:** Critical and high-severity Go vulnerabilities (and non-GHSA npm/Packagist CVEs) are stored as `unknown`, excluded from the Global Dependencies `critical · high` KPI counter, excluded when filtering by `critical`/`high`, and rendered with low-priority `outline` badges.
- **Exploitability:** N/A (business logic defect causing severe alert fatigue/missed critical CVEs).
- **Recommendation:** Parse standard OSV `detail.severity` (`CVSS_V3` / `CVSS_V4` vector → base score → Critical ≥ 9.0, High ≥ 7.0, Medium ≥ 4.0, Low > 0) as a fallback (or primary source) when `database_specific.severity` is absent, and check `affected[].database_specific?.severity` / `ecosystem_specific?.severity`.
- **Verification:** Add unit tests in `osv-client.test.ts` with real-world `GO-*` and `CVE-*` OSV JSON payloads lacking `database_specific.severity` and verify accurate `critical`/`high`/`medium`/`low` mapping.

---

### Finding 7: Scan History Pruning Deletes the Last Successful Scan, Silently Zeroing Out Project Hub and Global Overview Counts

- **Severity:** Medium
- **Category:** Data Integrity
- **Location:**
  - [dependency-scans.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L47-L61) (`pruneOldScans`)
  - [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L57-L73) (`getLatestScanSummaryForTarget`)
  - [dependency-summary.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L74-L100), [L159-L168](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L159-L168), [L250-L287](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L250-L287)
- **Current behavior:** `pruneOldScans` keeps only the 30 newest `dependency_scans` rows regardless of `status`. Meanwhile, `dependency_packages` and `dependency_vulnerabilities` preserve the last successful snapshot, and all summary views (`Project Card`, `All Projects`, `Global Overview`, `Target Card`) read counts from the latest `status = 'success'` row in `dependency_scans`.
- **Problem:** After 30 consecutive failed scans (e.g., an expired Git PAT on a `daily` target for 30 days, or 30 manual retries), `pruneOldScans` deletes the last `status = 'success'` row.
- **Impact:** Data divergence between tables: `dependency_vulnerabilities` still holds critical CVEs (visible only when opening that specific target's snapshot), while Project Hub cards, All Projects table, Target Cards, and Global Dependencies Overview suddenly show `0 vulns · up to date` / `Clean` — hiding known security vulnerabilities.
- **Exploitability:** N/A (organic operational failure mode).
- **Recommendation:** Exclude the latest `status = 'success'` scan ID for each target from `pruneOldScans` (e.g., `AND id != COALESCE((SELECT id FROM dependency_scans WHERE target_id = ? AND status = 'success' ORDER BY id DESC LIMIT 1), -1)`), or store `last_success_scan_id` / summary counts directly on `dependency_targets`.
- **Verification:** Seed 1 successful scan with vulnerabilities, followed by 30 failed scans; assert that the successful scan row is retained and `/api/dependencies/overview` + `/api/project-hub/summaries` still report the exact vulnerability and outdated counts.

---

### Finding 8: Transient Registry Failures Silently Overwrite Outdated Counts with Zeros, and UI Displays "Up to date" for Unchecked Packages

- **Severity:** Medium
- **Category:** Business Logic
- **Location:**
  - [registry-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L43-L61), [L87-L106](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L87-L106), [L121-L145](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L121-L145)
  - [osv-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L66-L82) (`fetchVulnDetail`)
  - [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L94-L122)
  - [dependency-packages-table.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/dependency-packages-table.tsx#L58-L65)
- **Current behavior:**
  - Every HTTP error (network failure, timeout, `429`, `503`) in `fetchNpmLatestVersion`, `fetchGoLatestVersion`, and `fetchPackagistLatestVersion` is caught and returns `null`. `resolveEcosystemScan` maps `latest = null` to `update_type = 'none'` and proceeds to `completeScanSuccess`.
  - Similarly, if OSV `querybatch` succeeds but `fetchVulnDetail` fails/times out for all advisories, `osv-client.ts` silently stores `severity = 'unknown'`, `fixed_version = null`, `summary = null`.
  - In `DependencyPackagesTable`, any package with `updateType === 'none'` — including every transitive package (`latestVersion: null`) and every failed registry lookup — renders the text `"Up to date"`.
- **Problem:** A transient registry outage or rate-limiting event during a scheduled scan marks the scan `success` and **erases** the last-known-good outdated counts (violating User Story 23: transient registry failures should not wipe out visibility). And showing `"Up to date"` when `latestVersion === null` misleads operators about private, transitive, or failed-lookup packages.
- **Impact:** Operators falsely believe outdated packages have been updated or that failed/private/transitive packages are current.
- **Exploitability:** N/A (failure-mode business logic bug).
- **Recommendation:**
  1. Track registry lookup failure rates (`404` vs network/5xx/429 errors): if all (or a high threshold of) direct-dependency lookups fail due to non-404 network/rate-limit errors, fail the scan so the last-known-good snapshot is preserved. Do the same if `fetchVulnDetail` fails for matched advisories.
  2. In `DependencyPackagesTable`, render `"—"` (or `"Not checked"` / `"Unknown"`) when `!pkg.isDirect` or `pkg.latestVersion === null`, reserving `"Up to date"` strictly for direct packages where `latestVersion !== null && updateType === 'none'`.
- **Verification:** Stub `registry.npmjs.org` to return `503` for all packages after a prior successful scan; verify the scan records `failed` and preserves previous outdated counts. Verify UI renders `"—"` for transitive/unchecked packages.

---

### Finding 9: Synchronous Manual Scan Endpoint Exceeds Nginx's Default 60s `proxy_read_timeout`

- **Severity:** Medium
- **Category:** Reliability
- **Location:**
  - [dependencies.routes.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependencies.routes.ts#L78-L82)
  - [nginx/nginx.conf](file:///home/atwork/workspace/meeatwork-workspace-next-express/nginx/nginx.conf#L105-L114), [nginx/nginx.prod.conf](file:///home/atwork/workspace/meeatwork-workspace-next-express/nginx/nginx.prod.conf#L98-L107)
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L13) (`GIT_TIMEOUT_MS = 60_000`)
- **Current behavior:** `POST /api/dependencies/targets/:targetId/scan` blocks the HTTP response until Git clone/checkout (up to 4 × 60s), all registry calls (10s each, Go does up to 2 sequential calls per module), and OSV queries (15s each) complete. In both Nginx configs, this route falls under the default `location /api/` block with Nginx's implicit 60-second `proxy_read_timeout`.
- **Problem:** Any manual scan taking >60 seconds receives a `504 Gateway Timeout` from Nginx in Docker/production deployments, while the backend continues executing the scan.
- **Impact:** Frontend shows an error toast and stops spinning without refreshing; clicking "Scan now" again fails with `409 A dependency scan is already running for this target`, leaving the operator confused with no in-progress indicator.
- **Exploitability:** Easily triggered legitimately by scanning a repository with 50+ direct dependencies or a slow Git/registry host.
- **Recommendation:**
  - *Short-term:* Add a dedicated Nginx location block `location ~ ^/api/dependencies/targets/[^/]+/scan$` with `proxy_read_timeout 5m;` (matching the pattern used for `/api/backup-jobs/[^/]+/(result|verify)$`).
  - *Long-term:* Make `POST /targets/:targetId/scan` return `202 Accepted` with the created `running` scan record and execute the scan asynchronously while the frontend polls `/snapshot` until `status !== 'running'`.
- **Verification:** Simulate a 65-second scan behind the Nginx gateway container; confirm no 504 timeout (or immediate 202 response + UI polling completion).

---

### Finding 10: Ecosystem Parser & Registry Bugs Cause Go False-Positive CVEs, Node Direct/Outdated Inflation, and Broken Packagist Lookups

- **Severity:** Medium
- **Category:** Business Logic
- **Location:**
  - [go-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/go-manifest-parser.ts#L36-L145) (`parseGoMod`, `parseGoSum`, `mergeGoDependencies`)
  - [node-manifest-parser.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts#L62-L128), [L257-L328](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts#L257-L328) (`parsePackageLockJson`, `mergeNodeDependencies`)
  - [registry-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L114) (`fetchPackagistLatestVersion`)
  - [semver.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/semver.ts#L34-L59) (`normalizeVersionSpec`)
- **Current behavior & Problems:**
  1. **Go `go.sum` false-positive CVEs:** `parseGoSum` includes *every* module/version line in `go.sum` — including `/go.mod` checksum lines for older, pruned, or unchosen MVS versions that are NOT part of the Go build list — and submits all of them to OSV.dev. Furthermore, `parseGoMod` ignores `replace` directives (reporting pre-replacement vulnerable versions) and single-line `require ( pkg v1.0.0 )`.
  2. **Node transitive versions misclassified as direct:** `mergeNodeDependencies` checks `directByName.get(pkg.name)` for every entry in `lockedPackages`. When a lockfile contains both direct `lodash@4.17.21` and nested transitive `node_modules/old-plugin/node_modules/lodash@3.10.1`, *both* get marked `isDirect: true`, inflating `direct_packages` and counting the transitive `3.10.1` as a major outdated direct dependency. Also, `parsePackageLockJson` ignores `entry.name` for `npm:` aliases, causing OSV lookups to miss CVEs in aliased packages.
  3. **Packagist uppercase URL 404 bug:** `fetchPackagistLatestVersion` requests `https://repo.packagist.org/p2/${packageName}.json` without lowercasing `packageName` (even though line 131 lowercases the response lookup key `data.packages?.[packageName.toLowerCase()]`). Real Packagist returns `404` for uppercase vendor/package paths; `scanner-php.test.ts:251` masked this by keying its stub on mixed-case `'Acme/MixedCase'`.
  4. **Fallback specifier drops:** `normalizeVersionSpec` returns `null` (silently dropping packages) for common Composer/npm ranges without spaces like `^10.0|^11.0` or wildcards like `1.2.*` / `1.x`.
- **Impact:** False-positive vulnerability noise on Go targets, inflated outdated counts on Node targets, missed CVEs on npm-aliased packages, and missing update checks on mixed-case PHP packages or lockfile-less ranges.
- **Exploitability:** N/A (business logic defects).
- **Recommendation:**
  1. For Go: treat `go.mod` (`require` + `// indirect` + `replace`) as the authoritative build-list source for Go 1.17+ modules (which record all pruned transitive deps in `go.mod`), and exclude `/go.mod`-only `go.sum` lines when `go.mod` already lists the module at a newer version.
  2. For Node: distinguish top-level `node_modules/<name>` from nested `.../node_modules/<name>` in `package-lock.json` (and honor `entry.name` for aliases); mark only the resolved direct version as `isDirect: true`.
  3. Lowercase and validate `packageName` before building the Packagist URL.
  4. Handle `|` unions and `x`/`*` wildcards in `normalizeVersionSpec`.
- **Verification:** Add unit tests with (a) `go.mod` at `v0.25.0` + `go.sum` containing historical `v0.10.0/go.mod`, (b) `package-lock.json` with nested duplicate versions and an `npm:` alias, (c) mixed-case Composer package asserting the request URL is lowercase, and (d) `^10.0|^11.0` / `1.2.*` fallback specs.

---

### Finding 11: In-Flight Scan Races with Target Deletion, Target Reconfiguration, Stale-Scan Recovery, and Project Archival

- **Severity:** Medium
- **Category:** Data Integrity
- **Location:**
  - [dependency-scans.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L63-L225) (`createRunningScan`, `completeScanSuccess`, `completeScanFailure`)
  - [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L184-L288) (`runDependencyScan`)
  - [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L207-L255) (`updateTarget`)
  - [projects.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/projects/projects.store.ts#L294-L297) (`updateProject`)
- **Current behavior & Problems:**
  1. **Target deleted mid-scan:** `ON DELETE CASCADE` removes the target and its `running` scan row. When the scan completes, `completeScanSuccess` throws `SQLITE_CONSTRAINT_FOREIGNKEY` inserting into `dependency_packages`, `runDependencyScan`'s `catch` invokes `completeScanFailure`, which updates 0 rows and returns `undefined` — causing Express to send HTTP `200` with an empty body.
  2. **Target edited mid-scan or between scans:** Editing a target's `ecosystem`, `repo_url`, `local_path`, or `subpath` leaves stale packages/vulnerabilities from the old ecosystem/source intact (e.g., Node packages displayed under a Go target), and an in-flight scan started before the edit will overwrite the updated target with old-ecosystem packages.
  3. **Stale-scan timeout race:** `completeScanSuccess` updates `WHERE id = ?` without checking `AND status = 'running'`. If Scan 1 exceeds 15 minutes and Scan 2 marks Scan 1 `failed` and starts running, Scan 1 finishing later overwrites its `failed` row back to `success` and clobbers `dependency_packages`/`dependency_vulnerabilities` mid-Scan 2. Additionally, `createRunningScan` marks stale scans `failed` without updating `dependency_targets.last_scan_status`.
  4. **Project archived mid-tick:** `updateProject` cancels in-flight Backup Jobs and Uptime queue items on archive, but not Dependency Scans; `runDependencyScan` skips `assertProjectModifiable` when `triggerType === 'scheduled'`, so targets queued at the start of a long scheduler tick still execute after their Project is archived.
  5. **No DB uniqueness guard:** There is no partial unique index (`WHERE status = 'running'`) on `dependency_scans(target_id)` enforcing single active scan per target at the schema level.
- **Impact:** Corrupt or mismatched snapshots (wrong ecosystem/repo), HTTP 200 empty responses on delete races, and scheduled scans running on archived projects.
- **Exploitability:** Triggered by concurrent operator actions (editing/deleting/archiving during a scan) or slow scans overlapping the 15-minute stale threshold.
- **Recommendation:**
  1. Add partial unique index `CREATE UNIQUE INDEX IF NOT EXISTS idx_dependency_scans_running_target ON dependency_scans(target_id) WHERE status = 'running'`.
  2. In `completeScanSuccess` / `completeScanFailure`, verify the scan row still exists with `status = 'running'` (and that `target.updated_at` / source config hasn't changed, or clear snapshot on source/ecosystem change in `updateTarget`); if the target was deleted, abort cleanly instead of returning `undefined`.
  3. Re-check `archivedAt === null` inside `runDependencyScan` for scheduled scans too, and update `dependency_targets.last_scan_status` when marking stale scans failed.
- **Verification:** Write concurrency tests in `scanner.service.test.ts` covering: (a) deleting a target while fetch is paused, (b) editing a target's ecosystem clears stale snapshot, (c) completing a scan already marked `failed` by stale timeout is rejected as a no-op, and (d) archiving a project mid-scheduler-tick skips remaining targets of that project.

---

### Finding 12: Unvalidated Package Names in Outbound Registry URLs and Missing Input Validation on Git Subpath/Branch & Local Path

- **Severity:** Medium
- **Category:** Security
- **Location:**
  - [registry-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L71), [L90](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L90), [L114](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L114)
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L87-L109), [L191](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L191)
  - [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L144-L156)
  - [local-path.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/local-path.ts#L16-L40)
- **Current behavior:**
  - `fetchPackagistLatestVersion` constructs `https://repo.packagist.org/p2/${packageName}.json` from untrusted `composer.json` keys validated only by `name.includes('/')`.
  - `fetchGoLatestVersion` constructs `https://proxy.golang.org/${encoded}/@latest` and `/@v/list` from untrusted `go.mod` module paths with no character/path validation or URL encoding.
  - `validateGitSubpath` does not reject `\n` or `\r` control characters before passing patterns to `git sparse-checkout set --no-cone ...patterns`.
  - `validateGitBranch` is never called in `validateTargetSourceFields` (create/update), allowing invalid branch strings (e.g., starting with `-` or containing control chars) to be persisted in SQLite until scan time.
  - `resolveAndValidateLocalPath` does not reject null bytes (`\0`).
- **Problem:** Untrusted manifests can inject `../`, `?`, `#`, or whitespace into outbound HTTPS requests to `repo.packagist.org` and `proxy.golang.org`. Newlines in `subpath` inject arbitrary pattern lines into `.git/info/sparse-checkout`, bypassing sparse-checkout path filtering and forcing Git to download arbitrary blobs from the repository.
- **Impact:** Path/query manipulation on public registry requests, sparse-checkout bypass leading to excessive disk/bandwidth consumption during Git checkout, and invalid target configurations accepted with HTTP 201/200.
- **Exploitability:** Malicious `composer.json` / `go.mod` in a tracked repo (unauthenticated if repo is already tracked) or authenticated user passing `subpath: "a\n/\nb"` or `branch: "--bad"`.
- **Recommendation:**
  1. Strictly validate package/module names before registry fetches: Packagist `/^[a-z0-9]([_.-]?[a-z0-9]+)*\/[a-z0-9](([_.]|-{1,2})?[a-z0-9]+)*$/i`; Go module paths against Go's valid module path charset (rejecting `..`, `?`, `#`, whitespace, control chars, and encoding segments).
  2. Reject control characters (`<= 0x1f`, `0x7f`) in `validateGitSubpath` and null bytes in `resolveAndValidateLocalPath`.
  3. Call `validateGitBranch(fields.branch)` inside `validateTargetSourceFields` at create/update time.
- **Verification:** Test malicious package names (`../../x#`, `foo/bar?q=1`) are skipped before calling `fetchImpl`; test `POST /targets` rejects `subpath: "apps\n/"`, `branch: "--upload-pack=x"`, and `local_path: "/root\0/x"` with HTTP `400`.

---

### Finding 13: Graceful Shutdown Leaks Orphaned `git` Processes, `/tmp` Directories, and Permanently Stuck `running` Scans

- **Severity:** Medium
- **Category:** Reliability
- **Location:**
  - [scheduler.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/scheduler.ts#L182-L231) (`gracefulShutdown`)
  - [server.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/server.ts#L28-L46) (`gracefulShutdown`)
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L163-L182) (`runGit`, `fetchGitSource`)
  - [dependency-scans.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L68-L75)
- **Current behavior:** On `SIGTERM`/`SIGINT`, `scheduler.ts` waits 10s, closes SQLite, and exits; `server.ts` waits 10s and force-exits. In-flight `execFileAsync('git', ...)` calls have no `AbortSignal`, so cleanup callbacks never run on forced exit, leaving `/tmp/meeatwork-dep-git-*` on disk and leaving `dependency_scans.status = 'running'` indefinitely. Stale `running` rows are only reconciled when `createRunningScan` is invoked for that exact target.
- **Problem:**
  1. For `manual` targets, a crash/restart mid-scan leaves the scan permanently displaying `Running` in Scan History until someone manually re-scans >15 minutes later.
  2. Repeated restarts during Git scans leak disk space in `/tmp`.
  3. In `scheduler.ts`, dependency ticks have no heartbeat/health observability (unlike backup ticks) and a transient error on a `weekly` target updates `last_scan_at`, delaying the next retry by a full 7 days.
- **Impact:** Permanent ghost `running` rows in history, `/tmp` disk accumulation, silent scheduler stalls, and 7-day blind spots after transient weekly scan failures.
- **Exploitability:** Occurs naturally during rolling container deployments, host reboots, or OOM restarts.
- **Recommendation:**
  1. Reconcile stale `running` scans (or fail all orphaned `running` scans for the owning process) on startup / periodically in `scheduler.ts` and clean up old `/tmp/meeatwork-dep-git-*` directories on startup.
  2. Thread an `AbortSignal` into `runDependencyScan` / `runGit` on `SIGTERM` so `git` terminates promptly and temp dirs are cleaned in `finally`.
  3. Consider backoff retry (e.g., retry failed scheduled scans after 1–4 hours rather than waiting 7 days for weekly targets) and log/record dependency tick health.
- **Verification:** Insert a stale `running` scan (>15m old) and verify startup/scheduler reconciliation marks it `failed` and updates `dependency_targets.last_scan_status` without requiring a new manual scan.

---

### Finding 14: Unvalidated OSV `reference_url` Schemes, Over-Broad `git` Subprocess Environment, and Resolved Local Path Leakage

- **Severity:** Low
- **Category:** Security
- **Location:**
  - [osv-client.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L55-L64) (`extractReferenceUrl`)
  - [dependency-vulnerabilities-list.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/dependency-vulnerabilities-list.tsx#L39-L48)
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L133-L151) (`buildGitEnv`)
  - [scanner.service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L130), [L145](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L145), [L163](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L163)
- **Current behavior:**
  - `extractReferenceUrl` stores any `references[].url` from OSV without verifying `http:`/`https:` scheme, and the frontend renders `<a href={vuln.referenceUrl}>`. (React 19 mitigates `javascript:` URIs, but `data:`, `file:`, or malformed schemes remain unvalidated.)
  - `buildGitEnv` spreads full `...process.env` (exposing `BETTER_AUTH_SECRET`, `AUTH_OWNER_PASSWORD`, `BACKUP_ALERT_WEBHOOK_TOKEN`, and ambient `GIT_*` vars) to `git` subprocesses without setting `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=/dev/null`.
  - Missing-manifest errors interpolate `resolvedDir` (the realpath on the host/container) into `error_message`.
- **Problem:** Violates defense-in-depth and least privilege; ambient `.gitconfig`/`.netrc` in container/dev environments can alter `git` behavior unexpectedly.
- **Impact:** Low direct exploitability, but increases blast radius if a `git` vulnerability or upstream OSV advisory tampering occurs.
- **Exploitability:** Requires upstream OSV advisory injection or `git` binary compromise.
- **Recommendation:**
  1. Validate `reference_url` parses as `http:` or `https:` in `extractReferenceUrl` (falling back to `https://osv.dev/vulnerability/...`).
  2. Construct a minimal `env` allowlist for `git` (`PATH`, `TMPDIR`, `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, `SSL_CERT_FILE`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS=echo`, `LC_ALL=C`).
  3. Report target-relative paths (e.g., `package.json not found in target`) rather than resolved container paths in `error_message`.
- **Verification:** Unit-test `extractReferenceUrl` with `javascript:alert(1)` and `data:text/html,...` (assert fallback to `osv.dev`); inspect `buildGitEnv` output does not contain `BETTER_AUTH_SECRET`.

---

### Finding 15: Frontend State, UX, and API Contract Inconsistencies

- **Severity:** Low
- **Category:** Business Logic
- **Location:**
  - [project-overview-tab.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/project-hub/components/project-overview-tab.tsx#L55-L84)
  - [use-project-dependencies.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/hooks/use-project-dependencies.ts#L20), [L42-L138](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/hooks/use-project-dependencies.ts#L42-L138), [L163-L170](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/hooks/use-project-dependencies.ts#L163-L170)
  - [global-dependencies-page.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx#L28), [L45-L86](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx#L45-L86)
  - [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L57-L81) vs [dependency-summary.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L169-L172), [L276](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L276) vs [dependency-snapshot.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-snapshot.store.ts#L110)
- **Current behavior & Problems:**
  1. **Missing Overview Tile:** `ProjectOverviewTab` renders a 3-tile grid (Tasks, Backups, Uptime) and omits Dependencies entirely, despite `ProjectCard` and `ProjectsTable` displaying all four domains.
  2. **Single `scanningTargetId` race:** Tracking only one `scanningTargetId: number | null` (instead of a `Set<number>`) causes clicking "Scan" on Target B while Target A is scanning to re-enable Target A's button (inviting `409` errors) and clear Target B's spinner prematurely when Target A finishes.
  3. **Stale snapshot & Project Hub cache:** `handleTargetSaved` does not increment `snapshotRefreshKey` when editing the currently selected target, leaving `snapshot.target` stale; target mutations and scans never call `router.invalidate()`, leaving Project Hub summaries stale.
  4. **Un-debounced global search & missing `AbortSignal`:** Every keystroke in `GlobalDependenciesFilters` triggers an immediate `/api/dependencies/overview` HTTP request (burning rate limit and re-running full SQL scans); `useProjectDependencies` omits `AbortController` when calling `fetchDependencyTargets`/`fetchDependencySnapshot`; React Strict Mode double-fetches `initialOverviewPromise` in `GlobalDependenciesPage`.
  5. **Dev/runtime vulnerability scope collision:** `packageScopeMap` keys only on `pkg.name` rather than `pkg.name + '@' + pkg.currentVersion`, misclassifying vulnerabilities when both a runtime version and a dev version of the same package exist.
  6. **Inconsistent `latest_scan` API contract & masked project failures:** `DependencyTargetRecord.latest_scan` means "latest *successful* scan" on `/targets`, but `GlobalDependencyTargetRecord.latest_scan` (which extends it) means "latest scan of *any* status" on `/overview`. Meanwhile, `getDependenciesSummariesByProjectIds` reports only the newest `last_scan_at` target's status, masking a failing target if another target in the same project scanned more recently and succeeded.
- **Impact:** Minor UX glitches, unnecessary API load, and subtle confusion when interpreting multi-target scan statuses.
- **Exploitability:** N/A.
- **Recommendation:** Track `scanningTargetIds` as a `Set<number>`, debounce global search (250–300ms), pass `AbortController.signal` in `useProjectDependencies`, refresh snapshot + invalidate router on mutations, add the Dependencies tile to `ProjectOverviewTab`, key `packageScopeMap` by `${name}@${version}`, and unify `latest_scan` vs `latest_success_scan` naming across endpoints.
- **Verification:** Add UI tests verifying concurrent scan spinners on two targets, editing the selected target updates displayed snapshot details, and typing in global search debounces requests.

---

### Finding 16: N+1 Queries, Redundant Full-History Reads, Missing Schema Constraints, and Minor Spec/Convention Gaps

- **Severity:** Informational
- **Category:** Architecture / Performance
- **Location:**
  - [dependency-targets.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L92-L99) (`listTargetsByProject` N+1)
  - [dependency-summary.store.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L74-L100), [L236-L237](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L236-L237)
  - [db-init-service.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/db-init-service.ts#L642-L732)
  - [dependencies.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/routes/_auth/dependencies.tsx#L3-L4)
  - [git-source-fetcher.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L187)
- **Current behavior & Observations:**
  - `listTargetsByProject` executes 1 query per target (`getLatestScanSummaryForTarget` N+1).
  - `listGlobalDependencyTargets` invokes `getLatestScansByTargetIds` twice, pulling up to 60 rows per target (all scan history) into JS memory rather than using a SQLite `ROW_NUMBER() OVER (PARTITION BY target_id ORDER BY id DESC)` window query.
  - SQLite tables lack `CHECK` constraints (`source_type`, `ecosystem`, `schedule`, `status`, `trigger_type`) and `UNIQUE(project_id, name)` on `dependency_targets`.
  - [dependencies.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/routes/_auth/dependencies.tsx#L3-L4) imports directly from `@/features/dependencies/api/...` and `types/...` instead of the `@/features/dependencies` public barrel.
  - UI labels the Git ref field `"Branch / ref (optional)"`, but `git clone --branch=<ref>` fails for commit SHAs or non-branch/tag refs.
  - `config.dependencyLocalRoots` ([config/index.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/config/index.ts#L185)) does not enforce that configured roots are absolute paths (relative entries resolve differently depending on `cwd`).
- **Recommendation:** Batch latest-scan lookups with a window query, add `CHECK` constraints on future migrations, export overview API/types from `@/features/dependencies/index.ts`, clarify the UI field as `"Branch or tag (optional)"` (or support commit SHAs via `git fetch origin <sha>`), and reject relative paths in `parsePathListEnv`.
- **Verification:** Verify SQL query count for `listTargetsByProject` with 10 targets is constant (≤2 queries) and `make check` passes after barrel cleanup.

---

## D. Abuse and Failure Scenarios

| Scenario | Actor / Trigger | Execution Path | Actual Impact |
| --- | --- | --- | --- |
| **1. Supply-chain symlink exfiltration** | External committer to any tracked repo (no MeeAtWork auth) | Scheduled scan → `fetchGitSource` (`core.symlinks=true`) → `scanGoDirectory` → `fs.readFileSync(go.sum)` → `parseGoSum` → DB + `api.osv.dev` | Reads arbitrary container-accessible files outside repo/allowlist; persists tokens in DB and leaks them outbound to OSV.dev. |
| **2. Git Credential PAT theft** | Any authenticated user (e.g., compromised session or peer user in `full` mode) | `POST /api/dependencies/projects/:id/targets` (`repo_url: https://attacker.example/x.git`, `git_credential_id: 1`) → `POST .../scan` → `buildGitEnv` | Server sends victim's decrypted `Authorization: Basic <base64(user:PAT)>` to attacker's server. |
| **3. SSRF via 302 redirect** | Authenticated user (`SSRF_GUARD_ENABLED=true`) | `POST .../targets` (`https://attacker.example/r.git`) → `validateGitRepoUrlNotSSRF` passes → `git clone` follows `302` to `http://169.254.169.254/...` or `http://rustfs:9000` | Bypasses SSRF guard; probes internal network/metadata and surfaces HTTP errors in scan history. |
| **4. OOM crash via npm packuments / parallel scans** | Normal large Node repo or authenticated user firing 10 concurrent scans | `POST .../targets/:id/scan` × 10 → 60 concurrent `fetchNpmLatestVersion` (`Accept: application/json`) → V8 heap spike | Exhausts `256M` `scheduler` or `512M` `backend` container memory, OOM-killing all workspace services. |
| **5. 30 consecutive scan failures (expired PAT)** | Operational failure over 30 days on `daily` target | `completeScanFailure` → `pruneOldScans` deletes last `status='success'` row → `getDependenciesSummariesByProjectIds` / `listGlobalDependencyTargets` | Project Hub & Global Overview flip from "5 critical vulns" to "0 vulns · up to date" while snapshot still holds CVEs. |
| **6. Public registry outage (`503`/`429`)** | External dependency outage during scheduled scan | `fetchNpmLatestVersion` catches `503`, returns `null` → `completeScanSuccess` commits `outdated_* = 0` | Last-known-good outdated counts are overwritten with zeros; UI displays `"Up to date"`. |
| **7. Manual scan > 60 seconds behind Nginx** | Slow Git remote or large direct-dep list | `POST .../scan` blocks >60s → Nginx returns `504` → user clicks Scan again → `409` | Broken UX; backend finishes asynchronously while UI never updates. |
| **8. Target deleted or container killed mid-scan** | Concurrent delete or `SIGTERM` during deployment | Delete cascades scan row → `completeScanSuccess` hits FK error → `completeScanFailure` returns `undefined`; or `SIGTERM` kills process after 10s | Empty HTTP 200 response on delete race; leaked `/tmp/meeatwork-dep-git-*` dirs and permanently stuck `running` scan rows on restart. |

---

## E. Improvement Opportunities

### Necessary Changes
1. **Harden Git & File Access:** `-c core.symlinks=false`, `-c http.followRedirects=false`, `GIT_ALLOW_PROTOCOL=http:https`, minimal sanitized env (`GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`), and `O_NOFOLLOW`/realpath-verified file reads with byte caps.
2. **Scope `Git Credential` to Origin/Host + Require HTTPS:** Prevent credential forwarding to arbitrary domains or cleartext `http://` URLs.
3. **Fix Memory & Timeout Resilience:** Switch npm to `application/vnd.npm.install-v1+json`, add a global scan concurrency cap, validate manifest/response sizes, and extend Nginx timeout (or move manual scans to async `202` + polling).
4. **Fix Core Parsing & Vulnerability Accuracy:** Multi-document `pnpm-lock.yaml`, monorepo root lockfile resolution, OSV CVSS severity parsing, Go `go.sum` MVS filtering, Node direct-vs-nested lockfile matching, and Packagist URL lowercasing/validation.
5. **Preserve Last-Known-Good State Under Failure:** Protect the latest `success` scan from `pruneOldScans`, fail scans on systemic registry outages instead of overwriting with zeros, and enforce DB partial unique index + `WHERE status = 'running'` guards on completion.

### Optional Enhancements
- Add **Dependencies** summary tile to [project-overview-tab.tsx](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/project-hub/components/project-overview-tab.tsx).
- Deep-link from `GlobalDependenciesTable` directly to the clicked target via `?tab=dependencies&targetId=<id>`.
- Add startup/periodic reconciliation for orphaned `running` scans and stale `/tmp/meeatwork-dep-git-*` folders, plus retry backoff for failed `weekly` scheduled scans.
- Add key-versioning or rotation CLI documentation for `BETTER_AUTH_SECRET`-encrypted `git_credentials` (shared with `storage_targets` and `trigger_token_encrypted`).
- Replace N+1 and double full-history SQL queries with window-function queries.

---

## F. Missing Test Coverage

Prioritized test scenarios missing from the current suite (note: `git-source-fetcher.ts`'s real `execFile` Git invocation is currently mocked out in `git-targets.test.ts` and has zero integration tests against a real local Git bare repo):

1. **Security — Symlink Escape Integration Tests (P0):** Real temporary bare Git repo (and local fixture dir) containing symlinked `go.sum`, `package.json`, and `subpath` pointing outside the checkout/allowed root; verify rejection and zero file reads.
2. **Security — Git Redirect SSRF & Credential Host-Binding Tests (P0):** Local HTTP server returning `302` to `127.0.0.1` verifying `http.followRedirects=false`; test attaching a host-bound `Git Credential` to a mismatched `repo_url` or `http://` URL fails with `400`.
3. **Security — Manifest Package Name & Subpath/Branch Injection Tests (P1):** Malicious `composer.json`/`go.mod` names (`../../x#`, `foo/bar?q=1`), `subpath` with `\n`, `branch` starting with `-`, and `local_path` with `\0`.
4. **Business Logic — Real-World Ecosystem Edge Cases (P1):**
   - Multi-document pnpm 12 `pnpm-lock.yaml` (like this repo's lockfile) and monorepo subpath with root lockfile.
   - Real OSV `GO-*` / `CVE-*` JSON with `severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/...' }]` and no `database_specific.severity`.
   - Go `go.mod` + `go.sum` with historical `/go.mod` entries and `replace` directives.
   - Node `package-lock.json` with nested duplicate versions and `npm:` aliases.
   - PHP Packagist lookup asserting lowercase URL path for mixed-case package names.
5. **Failure Recovery & Data Integrity Tests (P1):**
   - 1 successful scan followed by 30 failed scans — assert `pruneOldScans` preserves the successful scan and Project Hub/Global Overview counts remain intact.
   - Registry returning `503`/`429` for all direct packages — assert scan fails and preserves prior outdated counts.
   - OSV `querybatch` succeeding while `fetchVulnDetail` fails — assert no silent downgrade of existing snapshot.
6. **Concurrency & Lifecycle Race Tests (P1):**
   - Deleting a target while a scan is awaiting `fetch` — assert clean handling (no `undefined` HTTP 200 or unhandled FK error).
   - Editing a target's ecosystem/source clears or guards against stale/in-flight snapshots.
   - Stale-scan (>15m) recovery race where Scan 1 tries to call `completeScanSuccess` after Scan 2 already marked Scan 1 failed.
   - Archiving a project mid-scheduler-tick skips remaining due targets for that project.
7. **Frontend Concurrency & State Tests (P2):**
   - Triggering scans on two targets simultaneously maintains independent loading spinners.
   - Editing the currently selected target updates snapshot metadata; typing in global search debounces requests.

---

## G. Prioritized Action Plan

### P0 — Must Fix Immediately (Security & Severe Silent Defects)
1. **Fix Git & Local Symlink Arbitrary File Read** (Finding 1): Add `-c core.symlinks=false` to Git commands and `O_NOFOLLOW` / realpath file containment + byte cap in `scanner.service.ts`.
2. **Block Git HTTP Redirect SSRF** (Finding 2): Add `-c http.followRedirects=false` and `GIT_ALLOW_PROTOCOL=http:https` in `git-source-fetcher.ts`.
3. **Bind `Git Credential` to Allowed Origin/Host & Require HTTPS** (Finding 3): Add `allowed_origin` (or `host`) to `git_credentials` (DB migration + schema + UI) and enforce match in `validateTargetSourceFields` and `buildGitEnv`. *(Depends on schema migration before UI update.)*
4. **Prevent OOM Crashes on npm Scans** (Finding 5): Switch `fetchNpmLatestVersion` to `Accept: application/vnd.npm.install-v1+json`, add file/response byte limits, and add a global concurrent scan cap.

### P1 — High-Priority Fixes (Accuracy, Reliability & Integrity)
5. **Fix Multi-Document `pnpm-lock.yaml` & Monorepo Lockfile Lookup** (Finding 4).
6. **Parse Standard OSV CVSS `severity` Vectors** (Finding 6).
7. **Protect Last Successful Scan from 30-Scan Pruning** (Finding 7).
8. **Fail Scans on Systemic Registry Outages & Fix UI "Up to date" Label** (Finding 8).
9. **Fix Nginx Timeout (or Async Manual Scan)** (Finding 9): Add Nginx `proxy_read_timeout 5m;` immediately; optionally follow with async `202` + polling.
10. **Fix Go `go.sum` False Positives, Node Nested-Direct Bug, Packagist Lowercase/Encoding, & Input Validation** (Findings 10 & 12).
11. **Harden Scan Concurrency & Lifecycle Guards** (Finding 11): Add partial unique index, `WHERE status = 'running'` completion checks, target-delete/edit/archive guards. *(Do DB schema migration together with P0 #3 if shipping in one release.)*

### P2 — Important Improvements
12. **Graceful Shutdown & Orphan Reconciliation** (Finding 13): `AbortSignal` on `git` subprocesses, startup cleanup of stale `running` scans and `/tmp/meeatwork-dep-git-*` dirs, retry backoff for weekly failures.
13. **Defense-in-Depth Hardening** (Finding 14): Validate `http:`/`https:` on OSV `reference_url`, minimal `git` env with `GIT_CONFIG_NOSYSTEM=1` / `GIT_CONFIG_GLOBAL=/dev/null`, redact container realpaths in `error_message`.
14. **Frontend State & UX Fixes** (Finding 15): `Set<number>` scanning state, debounced global search, `AbortController` in `useProjectDependencies`, snapshot + router invalidation on mutations, Dependencies tile in `ProjectOverviewTab`, `name@version` scope map, consistent `latest_scan` API contract.

### P3 — Optional Enhancements
15. **Query & Architecture Cleanups** (Finding 16): Replace N+1 and double full-history queries with SQLite window functions, add `CHECK` constraints, fix barrel import in `routes/_auth/dependencies.tsx`, validate absolute `DEPENDENCY_LOCAL_ROOTS` at boot, and add target deep-linking from Global Overview.

---

## H. Unverified Areas

- **Runtime behavior against live external endpoints:** Because this is a static audit without live network execution, exact response edge cases of `registry.npmjs.org`, `proxy.golang.org`, `repo.packagist.org`, `api.osv.dev`, and specific Git host implementations (GitHub, GitLab, Forgejo, Bitbucket) were verified against their documented protocols and the codebase's request/response logic rather than live HTTP calls.
- **Exact `git` / `libcurl` version in the production `node:24-slim` image:** Default `http.followRedirects` (`initial`) and `core.symlinks` (`true` on Linux) reflect standard upstream Debian/Git defaults, but the exact Debian `git` package version built into the Docker image was not inspected at runtime.
- **Host/Compose deployment bind-mounts (`compose.local.yaml`):** `compose.local.yaml` is gitignored and unavailable; whether operators consistently mount `DEPENDENCY_LOCAL_ROOTS` with read-only permissions (`:ro`) into both `backend` and `scheduler` containers could not be verified.
- **Existing test suite runtime status:** Per audit-only rules, no source edits or destructive tests were executed; test coverage gaps were assessed by reading all backend and frontend test files in `modules/dependencies/` and `features/dependencies/`.

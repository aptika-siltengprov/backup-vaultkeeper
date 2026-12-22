# Findings Revalidation & Verification Audit: Project Dependencies (Dependency Tracking)

- **Original Audit Report:** [dependency-tracking-audit.md](./dependency-tracking-audit.md) (16 findings: Findings 1–16)
- **Feature:** Project Dependencies (**Dependency Tracking**)
- **Current Implementation:** `meeatwork-workspace-next-express` at commit `a3d8b50` (`dev/kwofie` / `v0.3.0`, clean working tree — no source changes since the original audit)
- **Audit Scope & Constraint:** Verification-only. Zero source files modified.

---

## A. Revalidation Summary

| Metric | Count |
| --- | ---: |
| **Total Original Findings** | 16 |
| **CONFIRMED** | 14 (Findings 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16) |
| **PARTIALLY CONFIRMED** | 2 (Findings 6, 12) |
| **NOT REPRODUCED** | 0 |
| **FALSE POSITIVE** | 0 |
| **FIXED** | 0 |
| **NEEDS MORE INVESTIGATION** | 0 |
| **Newly Discovered Findings** | 6 (`NEW-1` – `NEW-6`) |

### Overall Assessment of the Original Audit
The original audit was **highly accurate in root-cause identification (0 false positives)**, grounded in real source paths and line numbers, and caught the most severe security, parsing, and OOM defects. However, independent revalidation uncovered **meaningful technical inaccuracies, two severity over-classifications, and six overlooked issues** — including a **High-severity direct SSRF guard bypass (`NEW-1`)** in `platform/security/ssrf-guard.ts` that bypasses `SSRF_GUARD_ENABLED=true` without requiring a redirect server or DNS rebinding.

Key corrections discovered during revalidation:
- **Finding 12:** The reported sparse-checkout payload `"a\n/\nb"` did **not** reproduce in Git 2.43.0 (`/` alone matches nothing), though `"a\n/sub/\nb"` *does* inject arbitrary sparse-checkout lines; furthermore, `validateGitBranch` **is** enforced before `git` runs at scan time, preventing flag injection (`Medium → Low`).
- **Finding 6:** Parsing OSV `detail.severity[]` (CVSS) fixes non-GHSA records that publish CVSS, **but** many Go (`GO-*`) advisories omit *both* `database_specific.severity` and top-level `severity[]`, requiring `aliases` (`CVE-*`/`GHSA-*`) fallback; because advisories are still detected and counted in `totalVulns`, severity was recalibrated (`High → Medium`).
- **Finding 1:** V8 `JSON.parse` error messages leak only a short (~10-char) prefix of `/proc/self/environ` rather than full env secrets, whereas `go.sum` symlink parsing can read full multi-token text files and extract text chunks from `appuser`-readable `/app/data/auth.db`, and lexical-only `safeJoin(repoDir, cleanSubpath)` also fails to contain directory symlinks.
- **Finding 10:** Single-line `require ( pkg v1.0.0 )` in `parseGoMod` is **worse** than reported — instead of ignoring it, it emits a corrupted package `{ name: '(', version: 'pkg' }`.
- **Finding 11:** Cross-process `createRunningScan` calls are actually serialized by SQLite WAL's write lock because the first statement inside `db.transaction` is an `UPDATE`, though the missing partial unique index and completion/delete/edit/archive races remain valid.

---

## B. Findings Revalidation Matrix

| Original ID | Finding | Original Severity | Revised Severity | Status | Summary |
| --- | --- | --- | --- | --- | --- |
| **Finding 1** | Arbitrary Container File Read via Unchecked Symlinks in Git Checkouts and Local Targets | High | **High** | **CONFIRMED** | Empirically reproduced with real `git` sparse checkout; refined `/proc/self/environ` snippet nuance and added `subpath` directory-symlink + `/app/data/auth.db` impact. |
| **Finding 2** | SSRF Guard Bypass in Git Source Fetching via HTTP Redirects and DNS Rebinding | High | **High** | **CONFIRMED** | Verified `git-source-fetcher.ts` omits `-c http.followRedirects=false` and `GIT_ALLOW_PROTOCOL=http:https`, and performs separate Node/libcurl DNS lookups. |
| **Finding 3** | Plaintext Exfiltration of Any Stored `Git Credential` PAT via Arbitrary `repo_url` Binding | High | **High** | **CONFIRMED** | Verified `git_credentials` has no host/origin binding, `buildGitEnv` derives `origin` from target `repo_url`, and cleartext `http://` is permitted. |
| **Finding 4** | `parsePnpmLockYaml` Drops All Packages in Multi-Document `pnpm-lock.yaml` and Monorepo Subpaths | High | **High** | **CONFIRMED** | Empirically reproduced on this repo's `pnpm-lock.yaml`: parsed only 15 `@pnpm/exe.*`/`pnpm` entries from doc 1 and 0 project packages from doc 2. |
| **Finding 5** | Container OOM & Resource Exhaustion via Full npm Packuments, Uncapped File Reads, and Unlimited Global Scan Concurrency | High | **High** | **CONFIRMED** | Verified `Accept: application/json` at concurrency 6 in `256M` `scheduler` / `512M` `backend` (`compose.yaml` & `compose.prod.yaml`), uncapped reads, and no global scan semaphore. |
| **Finding 6** | OSV.dev Severity Parsing Ignores Standard CVSS `severity` Field, Misclassifying Most Go and Many Non-GHSA Advisories as `unknown` | High | **Medium** | **PARTIALLY CONFIRMED** | Confirmed `osv-client.ts` ignores `detail.severity[]`, but many `GO-*` records omit `severity[]` too (need `aliases` lookup); advisories are still reported in totals (`High → Medium`). |
| **Finding 7** | Scan History Pruning Deletes the Last Successful Scan, Silently Zeroing Out Project Hub and Global Overview Counts | Medium | **Medium** | **CONFIRMED** | Verified `pruneOldScans` deletes oldest rows regardless of `status`, causing `dependency_vulnerabilities` and summary views to diverge after 30 failures. |
| **Finding 8** | Transient Registry Failures Silently Overwrite Outdated Counts with Zeros, and UI Displays `"Up to date"` for Unchecked Packages | Medium | **Medium** | **CONFIRMED** | Verified all registry/OSV-detail errors silently return `null` and commit `outdated_* = 0`; UI displays `"Up to date"` whenever `updateType === 'none'`. |
| **Finding 9** | Synchronous Manual Scan Endpoint Exceeds Nginx's Default 60s `proxy_read_timeout` | Medium | **Medium** | **CONFIRMED** | Verified synchronous `POST /targets/:targetId/scan` lacks an extended Nginx timeout in both `nginx.conf` and `nginx.prod.conf`. |
| **Finding 10** | Ecosystem Parser & Registry Bugs Cause Go False-Positive CVEs, Node Direct/Outdated Inflation, and Broken Packagist Lookups | Medium | **Medium** | **CONFIRMED** | All 4 sub-bugs confirmed; single-line Go `require ( ... )` actually emits bogus `{ name: '(', version: '<mod>' }` rather than ignoring it. |
| **Finding 11** | In-Flight Scan Races with Target Deletion, Target Reconfiguration, Stale-Scan Recovery, and Project Archival | Medium | **Medium** | **CONFIRMED** | Delete-race HTTP 200 empty body, edit/stale-timeout overwrite races, and archive mid-tick gap confirmed; `createRunningScan` is WAL-serialized by leading `UPDATE`. |
| **Finding 12** | Unvalidated Package Names in Outbound Registry URLs and Missing Input Validation on Git Subpath/Branch & Local Path | Medium | **Low** | **PARTIALLY CONFIRMED** | Registry URL interpolation & newline sparse-checkout confirmed (`"a\n/sub/\nb"` works, `"a\n/\nb"` does not); `validateGitBranch` IS enforced at scan time (`Medium → Low`). |
| **Finding 13** | Graceful Shutdown Leaks Orphaned `git` Processes, `/tmp` Directories, and Permanently Stuck `running` Scans | Medium | **Medium** | **CONFIRMED** | Verified 10s forced exit with no `AbortSignal`, no startup/periodic stale-scan or `/tmp` cleanup, and 7-day weekly failure retry delay. |
| **Finding 14** | Unvalidated OSV `reference_url` Schemes, Over-Broad `git` Subprocess Environment, and Resolved Local Path Leakage | Low | **Low** | **CONFIRMED** | Verified `extractReferenceUrl`, `...process.env` without `GIT_CONFIG_NOSYSTEM`/`GLOBAL`, and `${resolvedDir}` interpolation in error messages. |
| **Finding 15** | Frontend State, UX, and API Contract Inconsistencies | Low | **Low** | **CONFIRMED** | All 6 sub-items confirmed, including verifying `SearchFilterPill` has no internal debounce. |
| **Finding 16** | N+1 Queries, Redundant Full-History Reads, Missing Schema Constraints, and Minor Spec/Convention Gaps | Informational | **Informational** | **CONFIRMED** | All 6 observations confirmed, including empirically verifying `git clone --branch=<sha>` failure. |

---

## C. Detailed Verification Results

### CONFIRMED Findings

#### Finding 1: Arbitrary Container File Read via Unchecked Symlinks in Git Checkouts and Local Targets
1. **Original ID & Title:** Finding 1 — Arbitrary Container File Read via Unchecked Symlinks in Git Checkouts and Local Targets
2. **Original Severity:** High
3. **Revised Severity:** High (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [git-source-fetcher.ts:185-196](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L185-L196)
   - [local-path.ts:68-77](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/local-path.ts#L68-L77)
   - [scanner.service.ts:63-85, 128-182](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L63-L85)
   - [go-manifest-parser.ts:69-94](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/go-manifest-parser.ts#L69-L94)
   - [apps/backend/Dockerfile:36-39](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/Dockerfile#L36-L39)
6. **Actual Execution Path:** `runDependencyScan` → `fetchGitSource` (clones without `-c core.symlinks=false`, checks out symlink blob, returns `safeJoin(repoDir, cleanSubpath)` without `realpathSync`) OR `resolveAndValidateLocalPath` (checks `realpathSync` on target directory only) → `scanGoDirectory` / `scanNodeDirectory` / `scanPhpDirectory` → `fs.existsSync(filePath)` + `fs.readFileSync(filePath, 'utf8')` → parser → `completeScanSuccess` / `queryOsvVulnerabilities` / `completeScanFailure`.
7. **Evidence:** Neither `git clone` nor `git checkout` passes `-c core.symlinks=false`. `safeJoin` ([path-validator.ts:9-29](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/utils/path-validator.ts#L9-L29)) is purely lexical. All manifest/lockfile reads use raw `fs.readFileSync`. In the production container ([Dockerfile:36-39](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/Dockerfile#L36-L39)), `/app/data/auth.db`, `/app/uploads`, and `/app/backups` are owned by `appuser`.
8. **Verification Method:** Static code trace + non-destructive local reproduction in `/tmp` using `/usr/bin/git` (`2.43.0`) with a dummy file outside a test repo.
9. **Reproduction Result:** **Reproduced.** Running the exact sequence `git clone --depth=1 --no-checkout` → `git sparse-checkout set --no-cone /go.mod /go.sum` → `git checkout` materialized `go.sum` as an OS symlink (`islink = True`, `realpath` matched the outside dummy file) and reading it returned the outside file's contents.
10. **Assumptions & Limitations:** Clarification on original audit's `/proc/self/environ` claim: V8's `JSON.parse` `SyntaxError` truncates invalid input to a short (~10-character) snippet around the unexpected token, so symlinking `package.json -> /proc/self/environ` leaks only a short prefix (typically `PATH=...`), not arbitrary env secrets. However, `go.sum` symlinks read *every* line containing ≥3 whitespace-separated tokens verbatim into `dependency_packages` and outbound OSV payloads — affecting text files (`/etc/hosts`, mounted configs) and even UTF-8 text chunks inside `appuser`-owned `/app/data/auth.db` (which contains plaintext project/user/task/credential metadata).
11. **Revised Impact & Exploitability:** **High.** Exploitable by any external committer to a tracked Git repository (no MeeAtWork credentials needed, triggered on scheduled scan) or by any authenticated user to bypass disabled `DEPENDENCY_LOCAL_ROOTS`.
12. **Updated Recommendation:**
    1. Pass `-c core.symlinks=false` to `git clone` and `git checkout`, and validate `realpathSync(directory)` stays within `realpathSync(repoDir)` for `subpath` in `git-source-fetcher.ts`.
    2. Use a shared `readRegularFileWithinRoot(rootDir, filename, maxBytes)` helper opening files with `fs.constants.O_NOFOLLOW` (verifying `fstatSync(fd).isFile()` and `realpathSync` containment).
    3. Return fixed generic error messages for malformed JSON in `parsePackageJson`/`parseComposerJson`/`parseComposerLock` instead of forwarding V8's raw `SyntaxError.message` into `dependency_scans.error_message`.

---

#### Finding 2: SSRF Guard Bypass in Git Source Fetching via HTTP Redirects and DNS Rebinding
1. **Original ID & Title:** Finding 2 — SSRF Guard Bypass in Git Source Fetching via HTTP Redirects and DNS Rebinding
2. **Original Severity:** High
3. **Revised Severity:** High (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [git-source-fetcher.ts:120-131, 171-193](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L120-L131)
   - [ssrf-guard.ts:82-141](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/platform/security/ssrf-guard.ts#L82-L141)
6. **Actual Execution Path:** `validateGitRepoUrlNotSSRF` calls `dns.lookup(hostname, { all: true })` in Node.js → `fetchGitSource` spawns `/usr/bin/git clone --depth=1 --filter=blob:none --no-checkout -- <repoUrl> <repoDir>` without `-c http.followRedirects=false` or `GIT_ALLOW_PROTOCOL=http:https` → `libcurl` performs a second DNS lookup and follows HTTP 301/302/307/308 redirects on the initial `info/refs` request.
7. **Evidence:** Verified directly in [git-source-fetcher.ts:185-193](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L185-L193): no `-c http.followRedirects=false` and no `GIT_ALLOW_PROTOCOL`. Upstream Git's default `http.followRedirects` is `initial`. Errors from `git` stderr (including HTTP status codes/messages) are persisted via `sanitizeGitError` into `dependency_scans.error_message`.
8. **Verification Method:** Static code trace of `git-source-fetcher.ts` and `ssrf-guard.ts`. (Live network redirect test was not run due to sandbox network isolation.)
9. **Reproduction Result:** Not executed over live network; confirmed via code inspection and Git's `http.followRedirects=initial` specification.
10. **Assumptions & Limitations:** Modern `git`/`libcurl` restricts HTTP redirects to `http`/`https` schemes (not `file://`), so the redirect target is limited to internal HTTP/HTTPS endpoints (e.g., `169.254.169.254`, `127.0.0.1:3000`, `rustfs:9000`). Note also **`NEW-1`**, which allows bypassing `ssrf-guard.ts` directly without a redirect server.
11. **Revised Impact & Exploitability:** **High.** Any authenticated user with an external HTTP server returning a `302` (or 0-TTL DNS rebinding) bypasses `SSRF_GUARD_ENABLED=true`.
12. **Updated Recommendation:** Add `-c http.followRedirects=false` and `GIT_ALLOW_PROTOCOL=http:https` to all `git` invocations; sanitize `git` stderr before exposing in `error_message`; fix `NEW-1` in `ssrf-guard.ts`; and document residual DNS-rebinding risk (or pin resolved IPs via a local forward proxy if strict TOCTOU protection is required).

---

#### Finding 3: Plaintext Exfiltration of Any Stored `Git Credential` PAT via Arbitrary `repo_url` Binding
1. **Original ID & Title:** Finding 3 — Plaintext Exfiltration of Any Stored `Git Credential` PAT via Arbitrary `repo_url` Binding
2. **Original Severity:** High
3. **Revised Severity:** High (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [db-init-service.ts:642-649](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/db-init-service.ts#L642-L649)
   - [dependency-targets.store.ts:143-156](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L143-L156)
   - [scanner.service.ts:218-235](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L218-L235)
   - [git-source-fetcher.ts:144-150](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L144-L150)
6. **Actual Execution Path:** Authenticated user creates/updates a Git target with any `repo_url` (including `http://` or an attacker-controlled `https://` host) and any existing `git_credential_id` → `validateTargetSourceFields` checks only that the credential ID exists → `POST /targets/:id/scan` → `getDecryptedGitCredentialToken` decrypts PAT → `buildGitEnv` scopes `http.${new URL(repoUrl).origin}.extraHeader` to the *target's* `repo_url` origin and sends `Authorization: Basic base64(username:PAT)`.
7. **Evidence:** `git_credentials` has no host/origin column; `validateGitRepoUrl` accepts both `http:` and `https:` regardless of credential attachment; `buildGitEnv` derives `origin` solely from `repoUrl`.
8. **Verification Method:** Full end-to-end static trace across schema, store, routes, scanner, and Git env builder, plus inspection of `git-credentials.routes.test.ts` (confirming Secret Masking is an explicit security invariant).
9. **Reproduction Result:** Confirmed directly from code path.
10. **Assumptions & Limitations:** Requires an authenticated operator session. Highest impact in `AUTH_MODE=full` (any workspace user can steal PATs created by another user) or post-session-compromise in `AUTH_MODE=password`.
11. **Revised Impact & Exploitability:** **High.** Trivially exploitable in two authenticated API requests (`POST /targets` + `POST /scan`); completely defeats Secret Masking and also permits accidental cleartext `http://` PAT transmission.
12. **Updated Recommendation:** Add a required `allowed_origin` (or `allowed_host`) field to `git_credentials` (migration + schema + UI), enforce exact origin/host match in both `validateTargetSourceFields` and `buildGitEnv`, and reject `http://` URLs whenever `git_credential_id` is set.

---

#### Finding 4: `parsePnpmLockYaml` Drops All Packages in Multi-Document `pnpm-lock.yaml` (pnpm v10+/v12) and Monorepo Subpaths
1. **Original ID & Title:** Finding 4 — `parsePnpmLockYaml` Drops All Packages in Multi-Document `pnpm-lock.yaml` (pnpm v10+/v12) and Monorepo Subpaths
2. **Original Severity:** High
3. **Revised Severity:** High (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [node-manifest-parser.ts:130-199, 275-310](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts#L130-L199)
   - [scanner.service.ts:57-85](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L57-L85)
   - [git-source-fetcher.ts:111-118](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L111-L118)
   - [pnpm-lock.yaml:1-120, 469-495](file:///home/atwork/workspace/meeatwork-workspace-next-express/pnpm-lock.yaml#L1-L120)
6. **Actual Execution Path:** `scanNodeDirectory` → `readNodeLockfile(resolvedDir)` (checks only `resolvedDir`, never parent workspace root) → `parsePnpmLockYaml` sets `inPackagesSection = true` at line 13 (`packages:` of doc 1) and executes `break` at line 97 (`snapshots:`), terminating before doc 2's `packages:` at line 469. Because `lockedPackages.length === 15 > 0`, `mergeNodeDependencies` treats the lockfile as populated, emits the 15 `@pnpm/exe.*`/`pnpm` entries, falls back to imprecise `package.json` specs for direct deps, and drops 100% of real transitive packages.
7. **Evidence:** Verified directly in `node-manifest-parser.ts:163-168` (`break`) and against this repository's `pnpm-lock.yaml` (`packages:` at lines 13 & 469; `snapshots:` at lines 97 & 5304; no `dev:` key under `packages:`). Also verified `parsePnpmPackageKey` splits only on `@`, failing on pnpm v5 `/pkg/ver` keys, and `getSparseCheckoutPatterns` omits root lockfiles when `subpath` is set.
8. **Verification Method:** Static code trace + empirical execution of the exact `parsePnpmLockYaml` loop logic against this repository's `pnpm-lock.yaml`.
9. **Reproduction Result:** **Reproduced.** Output on `pnpm-lock.yaml`: `parsed count = 15`, exclusively `@pnpm/exe.*@12.15.0` and `pnpm@12.15.0`; 0 of the repository's actual dependencies from line 469+ were parsed.
10. **Assumptions & Limitations:** None — verified on the project's own lockfile.
11. **Revised Impact & Exploitability:** **High.** Silent total blindness to transitive CVEs on modern pnpm v10+/v12 lockfiles and all Node monorepo subpath targets.
12. **Updated Recommendation:** Reset `inPackagesSection = false` instead of `break` (or parse with a real YAML library, skipping `packageManagerDependencies`-only documents), support pnpm v5 `/pkg/ver` keys, derive pnpm v9 `dev` scope from `importers:`, and check out / walk up to root lockfiles (bounded by repo/allowed root) for monorepo `subpath` targets.

---

#### Finding 5: Container OOM & Resource Exhaustion via Full npm Packuments, Uncapped File Reads, and Unlimited Global Scan Concurrency
1. **Original ID & Title:** Finding 5 — Container OOM & Resource Exhaustion via Full npm Packuments, Uncapped File Reads, and Unlimited Global Scan Concurrency
2. **Original Severity:** High
3. **Revised Severity:** High (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [registry-client.ts:6, 31-62](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L31-L62)
   - [scanner.service.ts:50, 63-85, 128-198](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L50)
   - [app.ts:67-76](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/app.ts#L67-L76)
   - [compose.yaml:58-60, 114-116](file:///home/atwork/workspace/meeatwork-workspace-next-express/compose.yaml#L58-L60) & [compose.prod.yaml:57-59, 113-115](file:///home/atwork/workspace/meeatwork-workspace-next-express/compose.prod.yaml#L57-L59)
6. **Actual Execution Path:** Scheduled scan in `256M` `scheduler` (or concurrent manual scans in `512M` `backend`) → `fetchLatestVersionsForPackages` fires 6 concurrent `fetch('https://registry.npmjs.org/<pkg>', { headers: { Accept: 'application/json' } })` → parses full multi-MB packuments in V8 heap via `res.json()`. Unbounded `fs.readFileSync` and `res.json()`/`res.text()` have no byte caps; `activeTargetScans` is per-target only; manual scan shares the 500-req/15m generic limiter.
7. **Evidence:** Verified in both `compose.yaml` and `compose.prod.yaml` (`backend: 512M`, `scheduler: 256M`), `registry-client.ts:40` (`Accept: application/json`), `registry-client.ts:6` (`DEFAULT_CONCURRENCY = 6`), and `scanner.service.ts`.
8. **Verification Method:** Static code and Docker Compose inspection.
9. **Reproduction Result:** Not stress-tested live against Docker memory cgroups (audit-only); confirmed by inspection of payload format, concurrency, and container limits.
10. **Assumptions & Limitations:** Exact OOM threshold depends on the direct dependencies of scanned Node repos, but popular packages (`typescript`, `@types/node`, `next`, `aws-sdk`) routinely serve 10–35+ MB full packuments vs <500 KB with abbreviated metadata.
11. **Revised Impact & Exploitability:** **High.** Can OOM-kill `scheduler` (halting Backups, Uptime, and Dependencies) during normal operation, or `backend` via parallel manual scans / oversized lockfiles.
12. **Updated Recommendation:** Switch `fetchNpmLatestVersion` to `Accept: application/vnd.npm.install-v1+json`, enforce byte caps on local/cloned manifest reads (e.g., 10–20 MB) and HTTP response bodies, add a global scan concurrency semaphore (e.g., max 2–3), and add a stricter rate limiter on `POST /api/dependencies/targets/:targetId/scan`.

---

#### Finding 7: Scan History Pruning Deletes the Last Successful Scan, Silently Zeroing Out Project Hub and Global Overview Counts
1. **Original ID & Title:** Finding 7 — Scan History Pruning Deletes the Last Successful Scan, Silently Zeroing Out Project Hub and Global Overview Counts
2. **Original Severity:** Medium
3. **Revised Severity:** Medium (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [dependency-scans.store.ts:47-61, 190, 219](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L47-L61)
   - [dependency-targets.store.ts:57-73](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L57-L73)
   - [dependency-summary.store.ts:74-100, 159-168, 237, 250-287](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L74-L100)
6. **Actual Execution Path:** 1 successful scan populates `dependency_packages`, `dependency_vulnerabilities`, and a `status = 'success'` row in `dependency_scans` → 30 subsequent failed scans each call `completeScanFailure` → `pruneOldScans` retains only the newest 30 rows by `id DESC`, deleting the `status = 'success'` row while leaving `dependency_packages` and `dependency_vulnerabilities` intact → `getLatestScanSummaryForTarget`, `getDependenciesSummariesByProjectIds`, and `listGlobalDependencyTargets` find no `status = 'success'` scan and report `0` vulnerabilities and `0` outdated packages.
7. **Evidence:** Verified SQL in `dependency-scans.store.ts:48-59` and all three summary readers. Confirmed `dependency-scheduler.service.test.ts:328-370` only tests pruning with interleaved successes (`i % 5 === 0`), never 30 consecutive failures.
8. **Verification Method:** Static code & SQL query trace.
9. **Reproduction Result:** Confirmed directly from SQL logic.
10. **Assumptions & Limitations:** Requires 30 consecutive failures (e.g., 30 days of an expired PAT on a `daily` target or 30 manual retries).
11. **Revised Impact & Exploitability:** **Medium.** Causes silent divergence between snapshot tables (holding CVEs) and Project Hub / Global Overview dashboards (showing `Clean` / `0 vulns`).
12. **Updated Recommendation:** Exclude the latest `status = 'success'` scan ID per target from `pruneOldScans`'s `DELETE` statement (or persist last-known-good summary counts on `dependency_targets`).

---

#### Finding 8: Transient Registry Failures Silently Overwrite Outdated Counts with Zeros, and UI Displays `"Up to date"` for Unchecked Packages
1. **Original ID & Title:** Finding 8 — Transient Registry Failures Silently Overwrite Outdated Counts with Zeros, and UI Displays `"Up to date"` for Unchecked Packages
2. **Original Severity:** Medium
3. **Revised Severity:** Medium (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [registry-client.ts:43-61, 87-106, 121-145](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L43-L61)
   - [osv-client.ts:66-82, 135-160](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L66-L82)
   - [scanner.service.ts:94-122](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L94-L122)
   - [dependency-packages-table.tsx:58-65](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/dependency-packages-table.tsx#L58-L65)
6. **Actual Execution Path:** Registry returns `503`/`429` or times out → `fetch*LatestVersion` catches and returns `null` → `resolveEcosystemScan` sets `latest_version = null`, `update_type = 'none'` → `completeScanSuccess` commits `outdated_* = 0`, wiping previous outdated counts. Similarly, `fetchVulnDetail` errors silently store `severity: 'unknown'`, `fixed_version: null`, `summary: null`. In UI, `pkg.updateType !== 'none'` is false for every transitive or unchecked package, rendering `"Up to date"`.
7. **Evidence:** Verified directly in all three registry functions, `fetchVulnDetail`, `resolveEcosystemScan`, and `dependency-packages-table.tsx:58-65`.
8. **Verification Method:** Static end-to-end backend + frontend trace.
9. **Reproduction Result:** Confirmed directly from code.
10. **Assumptions & Limitations:** Individual `404` responses (e.g., private packages) should continue to be tolerated; only systemic network/5xx/429 failures should abort the scan.
11. **Revised Impact & Exploitability:** **Medium.** Transient outages wipe out last-known-good outdated visibility, and transitive/private/failed packages are always mislabeled `"Up to date"`.
12. **Updated Recommendation:** Distinguish `404` from transient network/5xx/429 failures and fail the scan when systemic registry or OSV-detail failures occur; render `"—"` in `DependencyPackagesTable` when `!pkg.isDirect || pkg.latestVersion === null`.

---

#### Finding 9: Synchronous Manual Scan Endpoint Exceeds Nginx's Default 60s `proxy_read_timeout`
1. **Original ID & Title:** Finding 9 — Synchronous Manual Scan Endpoint Exceeds Nginx's Default 60s `proxy_read_timeout`
2. **Original Severity:** Medium
3. **Revised Severity:** Medium (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [dependencies.routes.ts:78-82](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependencies.routes.ts#L78-L82)
   - [nginx/nginx.conf:105-114](file:///home/atwork/workspace/meeatwork-workspace-next-express/nginx/nginx.conf#L105-L114), [nginx/nginx.prod.conf:98-107](file:///home/atwork/workspace/meeatwork-workspace-next-express/nginx/nginx.prod.conf#L98-L107)
   - [git-source-fetcher.ts:13](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L13)
6. **Actual Execution Path:** Browser calls `POST /api/dependencies/targets/:targetId/scan` through Nginx gateway (`location /api/`, default `proxy_read_timeout 60s`) → Express blocks while running up to 4×60s `git` commands + batched 10s registry calls + 15s OSV calls → after 60s Nginx returns `504` while backend continues scanning → retrying returns `409`.
7. **Evidence:** Both `nginx.conf` and `nginx.prod.conf` define extended `proxy_read_timeout` blocks only for `/api/backup-jobs/.../(upload|download|result|verify)`, not for `/api/dependencies/targets/.../scan`.
8. **Verification Method:** Static route and Nginx configuration inspection.
9. **Reproduction Result:** Confirmed directly from Nginx config and synchronous route handler.
10. **Assumptions & Limitations:** Applies whenever deployed behind the repository's Nginx gateway container (all Compose deployments).
11. **Revised Impact & Exploitability:** **Medium.** Breaks manual scanning UX on large or slow repos behind Docker/Nginx.
12. **Updated Recommendation:** Add `location ~ ^/api/dependencies/targets/[^/]+/scan$` with `proxy_read_timeout 5m;` in both Nginx configs immediately; longer-term, return `202 Accepted` with the `running` scan record and poll `/snapshot`.

---

#### Finding 10: Ecosystem Parser & Registry Bugs Cause Go False-Positive CVEs, Node Direct/Outdated Inflation, and Broken Packagist Lookups
1. **Original ID & Title:** Finding 10 — Ecosystem Parser & Registry Bugs Cause Go False-Positive CVEs, Node Direct/Outdated Inflation, and Broken Packagist Lookups
2. **Original Severity:** Medium
3. **Revised Severity:** Medium (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [go-manifest-parser.ts:18-145](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/go-manifest-parser.ts#L18-L145)
   - [node-manifest-parser.ts:62-97, 257-328](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts#L62-L97)
   - [registry-client.ts:114, 131](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L114) & [scanner-php.test.ts:30, 251](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner-php.test.ts#L30)
   - [semver.ts:34-59](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/semver.ts#L34-L59)
6. **Actual Execution Path:**
   - `parseGoSum` strips `/go.mod` and emits every historical MVS checksum line; `mergeGoDependencies` adds every `name@version` not matching `go.mod`'s exact version. `parseGoMod` ignores `replace` directives, AND on single-line `require ( github.com/foo/bar v1.0.0 )`, line 57 fails and line 62 passes `( github.com/foo/bar v1.0.0 )` to `parseGoRequireEntry`, emitting a **corrupted entry `{ name: '(', version: 'github.com/foo/bar' }`** (worse than merely ignoring it).
   - `mergeNodeDependencies` marks *every* lockfile version matching `directByName.get(pkg.name)` as `isDirect: true`, misclassifying nested transitive versions as direct; `parsePackageLockJson` ignores `entry.name` for `npm:` aliases.
   - `fetchPackagistLatestVersion` interpolates un-lowercased `packageName` into `https://repo.packagist.org/p2/${packageName}.json` despite lowercasing the response key on line 131 (masked by `scanner-php.test.ts:251`).
   - `normalizeVersionSpec` returns `null` for `^10.0|^11.0` and `1.2.*`/`1.x`.
7. **Evidence:** Verified line-by-line in all four files and `scanner-php.test.ts`.
8. **Verification Method:** Static code trace across parsers, registry client, semver utils, and test stubs.
9. **Reproduction Result:** Confirmed directly from code logic.
10. **Assumptions & Limitations:** None (note Packagist `/p2/` lowercase requirement is documented Packagist API behavior; not tested against live Packagist).
11. **Revised Impact & Exploitability:** **Medium.** Produces false-positive Go CVEs, inflated Node direct/outdated counts, missed `npm:` alias CVEs, and broken mixed-case PHP update checks.
12. **Updated Recommendation:** For Go, use `go.mod` (including `// indirect`, `replace`, and single-line `require ( ... )`) as the build list and skip `/go.mod`-only `go.sum` entries for modules already in `go.mod`; for Node, track top-level vs nested lockfile paths and honor `entry.name`; lowercase+validate Packagist names in URL; support `|` unions and `x`/`*` wildcards in `normalizeVersionSpec`.

---

#### Finding 11: In-Flight Scan Races with Target Deletion, Target Reconfiguration, Stale-Scan Recovery, and Project Archival
1. **Original ID & Title:** Finding 11 — In-Flight Scan Races with Target Deletion, Target Reconfiguration, Stale-Scan Recovery, and Project Archival
2. **Original Severity:** Medium
3. **Revised Severity:** Medium (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [dependency-scans.store.ts:63-225](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L63-L225)
   - [scanner.service.ts:184-288](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L184-L288)
   - [dependency-targets.store.ts:207-255](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L207-L255)
   - [projects.store.ts:294-297](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/projects/projects.store.ts#L294-L297)
   - [db-init-service.ts:675-701](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/db-init-service.ts#L675-L701)
6. **Actual Execution Path:**
   - *Delete mid-scan:* `ON DELETE CASCADE` removes target + running scan → `completeScanSuccess` hits `SQLITE_CONSTRAINT_FOREIGNKEY` → `catch` calls `completeScanFailure` → returns `undefined` → `res.json(undefined)` sends HTTP 200 empty body.
   - *Edit mid-scan / between scans:* `updateTarget` never clears `dependency_packages`/`dependency_vulnerabilities` when ecosystem/source changes, and an in-flight scan overwrites the updated target with old-ecosystem data.
   - *Stale-scan >15m race:* `completeScanSuccess` updates `WHERE id = ?` without `AND status = 'running'`, allowing a late Scan 1 to overwrite its `failed` row back to `success` and clobber Scan 2's target snapshot.
   - *Archive mid-tick:* `projects.store.ts:294-297` cancels Backup/Uptime work but not Dependencies; `scanner.service.ts:190` skips `assertProjectModifiable` when `triggerType === 'scheduled'`.
   - *Schema guard:* No partial unique index `WHERE status = 'running'`.
7. **Evidence:** Verified across all five files. **Nuance found during revalidation:** `createRunningScan` executes an `UPDATE` as the first statement inside `db.transaction`, so SQLite WAL acquires a write lock before `SELECT` (serializing concurrent `createRunningScan` calls across processes within the 5s busy timeout), and the stale-cleanup `last_scan_status` desync inside `createRunningScan` is transient while Scan 2 runs. All other races above are fully active.
8. **Verification Method:** Static code trace of SQLite transactions, foreign keys (`db.ts:18`), routes, and scheduler loop.
9. **Reproduction Result:** Confirmed directly from code paths.
10. **Assumptions & Limitations:** Requires concurrent operator mutation or scan duration exceeding `STALE_SCAN_TIMEOUT_MS` (15 min).
11. **Revised Impact & Exploitability:** **Medium.** Can corrupt snapshots with wrong-ecosystem data, return empty HTTP 200 responses, or execute scheduled scans on archived projects.
12. **Updated Recommendation:** Add partial unique index on `dependency_scans(target_id) WHERE status = 'running'`, guard `completeScanSuccess`/`completeScanFailure` with `WHERE id = ? AND status = 'running'` (and throw 404/no-op if target deleted), clear snapshot on ecosystem/source change in `updateTarget`, and enforce `archivedAt === null` inside `runDependencyScan` for scheduled scans too.

---

#### Finding 13: Graceful Shutdown Leaks Orphaned `git` Processes, `/tmp` Directories, and Permanently Stuck `running` Scans
1. **Original ID & Title:** Finding 13 — Graceful Shutdown Leaks Orphaned `git` Processes, `/tmp` Directories, and Permanently Stuck `running` Scans
2. **Original Severity:** Medium
3. **Revised Severity:** Medium (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [scheduler.ts:154-160, 182-231](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/scheduler.ts#L182-L231)
   - [server.ts:28-46](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/server.ts#L28-L46)
   - [git-source-fetcher.ts:163-182](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L163-L182)
   - [dependency-scans.store.ts:68-76, 214-217](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L68-L76)
   - [dependency-scheduler.service.ts:34-44](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scheduler.service.ts#L34-L44)
6. **Actual Execution Path:** On `SIGTERM`/`SIGINT`, `scheduler.ts` waits 10s then closes SQLite and calls `process.exit(0)`; `server.ts` waits 10s then calls `process.exit(1)`. `runGit` (`execFileAsync`) takes no `AbortSignal`, so in-flight `git` processes are not aborted, `finally` temp-dir cleanup does not run, and `dependency_scans` stays `status = 'running'` permanently (reconciled only if `createRunningScan` is later called for that exact target). Also, `completeScanFailure` updates `last_scan_at`, so a failed `weekly` target waits 7 days before retrying, and dependency ticks write no heartbeat.
7. **Evidence:** Verified in all five files.
8. **Verification Method:** Static code trace of shutdown handlers, `execFileAsync`, and scheduler timing logic.
9. **Reproduction Result:** Confirmed directly from code.
10. **Assumptions & Limitations:** Triggered whenever a container restarts/OOMs during a scan lasting >10s (or immediately on `SIGKILL`/OOM).
11. **Revised Impact & Exploitability:** **Medium.** Causes permanent ghost `running` rows in history for manual targets, `/tmp` accumulation, silent scheduler stalls, and 7-day blind spots after transient weekly failures.
12. **Updated Recommendation:** Thread an `AbortSignal` from shutdown handlers into `runDependencyScan`/`runGit`, reconcile orphaned `running` scans and stale `/tmp/meeatwork-dep-git-*` directories on startup and periodically in `scheduler.ts`, and add shorter retry backoff for failed `weekly` scans.

---

#### Finding 14: Unvalidated OSV `reference_url` Schemes, Over-Broad `git` Subprocess Environment, and Resolved Local Path Leakage
1. **Original ID & Title:** Finding 14 — Unvalidated OSV `reference_url` Schemes, Over-Broad `git` Subprocess Environment, and Resolved Local Path Leakage
2. **Original Severity:** Low
3. **Revised Severity:** Low (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [osv-client.ts:55-64](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L55-L64) & [dependency-vulnerabilities-list.tsx:39-48](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/dependency-vulnerabilities-list.tsx#L39-L48)
   - [git-source-fetcher.ts:133-151](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L133-L151)
   - [scanner.service.ts:130, 145, 163](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner.service.ts#L130)
6. **Actual Execution Path:** `extractReferenceUrl` returns any non-empty URL string from OSV without checking `http:`/`https:`, rendered as `<a href={vuln.referenceUrl}>`. `buildGitEnv` spreads `...process.env` (passing app secrets and ambient `GIT_*` vars, and not clearing `GIT_CONFIG_COUNT` when unauthenticated or disabling global/system gitconfig). Missing-manifest errors interpolate `resolvedDir` into `error_message`.
7. **Evidence:** Verified directly in all four files.
8. **Verification Method:** Static code inspection.
9. **Reproduction Result:** Confirmed directly from code.
10. **Assumptions & Limitations:** React 19 blocks `javascript:` URLs in `href` natively, limiting XSS risk to defense-in-depth (`data:`/`file:`/unexpected schemes); leaking `process.env` to `git` is only exploitable if `git` itself or ambient config is compromised.
11. **Revised Impact & Exploitability:** **Low.** Defense-in-depth hardening issues.
12. **Updated Recommendation:** Enforce `http:`/`https:` in `extractReferenceUrl`, build a strict allowlisted `env` for `git` with `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=/dev/null`, and report target-relative paths in missing-manifest errors.

---

#### Finding 15: Frontend State, UX, and API Contract Inconsistencies
1. **Original ID & Title:** Finding 15 — Frontend State, UX, and API Contract Inconsistencies
2. **Original Severity:** Low
3. **Revised Severity:** Low (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [project-overview-tab.tsx:55-84](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/project-hub/components/project-overview-tab.tsx#L55-L84)
   - [use-project-dependencies.ts:20, 33-39, 43, 83, 106-144, 163-170](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/hooks/use-project-dependencies.ts#L20)
   - [global-dependencies-page.tsx:28-76](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx#L28-L76)
   - [search-filter-pill.tsx:114](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/components/shared/search-filter-pill.tsx#L114)
   - [dependency-targets.store.ts:57-81](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L57-L81), [dependency-summary.store.ts:169-172, 236, 276](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L169-L172), [dependency-snapshot.store.ts:110](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-snapshot.store.ts#L110)
6. **Actual Execution Path:** Verified all 6 sub-items: (1) `ProjectOverviewTab` renders 3 tiles without Dependencies; (2) scalar `scanningTargetId` collides across concurrent target scans; (3) `handleTargetSaved` calls `selectTarget(saved.id)` which no-ops if already selected without bumping `snapshotRefreshKey` or calling `router.invalidate()`; (4) `SearchFilterPill` calls `onChange` on every keystroke with no debounce, `useProjectDependencies` omits `AbortController`, and `consumedInitialRef` double-fetches in React Strict Mode; (5) `packageScopeMap` keys on `pkg.name` only; (6) `latest_scan` means latest-success on `/targets`, latest-any on `/overview` & `/snapshot`, and `getDependenciesSummariesByProjectIds` overwrites `last_scan_status` with whichever target scanned newest.
7. **Evidence:** Verified directly in all referenced files, including confirming `SearchFilterPill` has no internal debounce.
8. **Verification Method:** Static frontend + backend code trace.
9. **Reproduction Result:** Confirmed directly from code.
10. **Assumptions & Limitations:** Strict Mode double-fetch occurs in development builds only.
11. **Revised Impact & Exploitability:** **Low.** UX/state glitches and API contract inconsistency.
12. **Updated Recommendation:** Keep original recommendation (`Set<number>` scanning state, 250–300ms search debounce, `AbortController`, snapshot refresh + `router.invalidate()`, Overview Dependencies tile, `${name}@${version}` scope map, unified `latest_scan` vs `latest_success_scan` contract).

---

#### Finding 16: N+1 Queries, Redundant Full-History Reads, Missing Schema Constraints, and Minor Spec/Convention Gaps
1. **Original ID & Title:** Finding 16 — N+1 Queries, Redundant Full-History Reads, Missing Schema Constraints, and Minor Spec/Convention Gaps
2. **Original Severity:** Informational
3. **Revised Severity:** Informational (unchanged)
4. **Verification Status:** **CONFIRMED**
5. **Relevant Files & Lines:**
   - [dependency-targets.store.ts:92-99](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L92-L99)
   - [dependency-summary.store.ts:74-100, 236-237](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-summary.store.ts#L74-L100)
   - [db-init-service.ts:642-732](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/db-init-service.ts#L642-L732)
   - [routes/_auth/dependencies.tsx:3-4](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/routes/_auth/dependencies.tsx#L3-L4)
   - [dependency-target-source-fields.tsx:59](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/dependency-target-source-fields.tsx#L59) & [git-source-fetcher.ts:187](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L187)
   - [config/index.ts:185-194](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/config/index.ts#L185-L194)
6. **Actual Execution Path:** All 6 observations verified in code.
7. **Evidence:** Verified `rows.map(mapTargetRow)` N+1, double `getLatestScansByTargetIds` full-history reads, absence of `CHECK` constraints, direct deep imports bypassing `@/features/dependencies`, `--branch=<sha>` failure, and unvalidated relative entries in `parsePathListEnv`.
8. **Verification Method:** Static inspection + local Git verification of `--branch=<commit-sha>`.
9. **Reproduction Result:** **Reproduced** `--branch=<sha>` failure: `git clone --depth=1 --no-checkout --branch=<sha>` exited with `128: fatal: Remote branch <sha> not found in upstream origin`.
10. **Assumptions & Limitations:** Note that `UNIQUE(project_id, name)` is a product choice rather than a bug; `CHECK` constraints are pure hardening.
11. **Revised Impact & Exploitability:** **Informational.** Maintainability, query efficiency, and minor UI copy accuracy.
12. **Updated Recommendation:** Batch latest-scan queries with SQLite `ROW_NUMBER() OVER (PARTITION BY target_id ORDER BY id DESC)`, export overview API/types from `@/features/dependencies/index.ts`, relabel `"Branch or tag (optional)"`, validate `path.isAbsolute` in `parsePathListEnv`, and add `CHECK` constraints in a future migration.

---

### PARTIALLY CONFIRMED Findings

#### Finding 6: OSV.dev Severity Parsing Ignores Standard CVSS `severity` Field, Misclassifying Most Go and Many Non-GHSA Advisories as `unknown`
1. **Original ID & Title:** Finding 6 — OSV.dev Severity Parsing Ignores Standard CVSS `severity` Field, Misclassifying Most Go and Many Non-GHSA Advisories as `unknown`
2. **Original Severity:** High
3. **Revised Severity:** **Medium** *(downgraded from High)*
4. **Verification Status:** **PARTIALLY CONFIRMED**
5. **Relevant Files & Lines:**
   - [osv-client.ts:16-43, 152](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L16-L43)
   - [scanner-go.test.ts:154](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/scanner-go.test.ts#L154)
   - [global-dependencies-page.tsx:90-97, 130-132](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx#L90-L97)
6. **Actual Execution Path:** `queryOsvVulnerabilities` fetches `/v1/vulns/:id` → `normalizeSeverity(detail?.database_specific?.severity)` → ignores standard OSV `detail.severity` (`CVSS_V3`/`CVSS_V4`) and `affected[].severity` → stores `severity = 'unknown'` whenever `database_specific.severity` is absent.
7. **Evidence:** Verified in `osv-client.ts:16-43, 152` and confirmed `scanner-go.test.ts:154` synthetically added `database_specific: { severity: 'HIGH' }` to `GO-2023-2102`. **Why PARTIALLY CONFIRMED:** The original report stated that Go (`GO-*`) advisories publish CVSS scores in top-level `detail.severity[]` and recommended only parsing `detail.severity[]`. In practice, Go's `vulndb` (`GO-*` entries on OSV.dev) frequently omits **both** `database_specific.severity` and top-level `detail.severity[]` — the CVSS score lives on the aliased `CVE-*` or `GHSA-*` OSV record. Thus the original recommendation alone would fail to fix many `GO-*` advisories.
8. **Verification Method:** Static code inspection of `osv-client.ts`, `scanner-go.test.ts`, and `global-dependencies-page.tsx`.
9. **Reproduction Result:** Confirmed via code inspection (live OSV.dev calls not executed due to sandbox network isolation).
10. **Assumptions & Limitations:** Live OSV.dev response schema for specific `GO-*` IDs was assessed from OSV/Go vulndb specifications rather than live HTTP queries.
11. **Revised Impact & Exploitability:** **Medium.** Vulnerabilities are *not* dropped — they remain persisted, shown in the Vulnerabilities tab, included in `totalVulns` ([global-dependencies-page.tsx:90-96](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/frontend/src/features/dependencies/components/global-dependencies-page.tsx#L90-L96)), and filterable via `severity=any` or `severity=unknown`. However, missing `critical`/`high` classification hides them from the `critical · high` KPI breakdown and critical/high filters.
12. **Updated Recommendation:** (1) Parse standard OSV `detail.severity` and `affected[].severity` (`CVSS_V3` / `CVSS_V4` vector → base score → severity), AND (2) when an advisory (especially `GO-*`) has neither `database_specific.severity` nor `severity[]`, optionally fetch/fallback to its `GHSA-*`/`CVE-*` `aliases` in OSV.dev to resolve severity.

---

#### Finding 12: Unvalidated Package Names in Outbound Registry URLs and Missing Input Validation on Git Subpath/Branch & Local Path
1. **Original ID & Title:** Finding 12 — Unvalidated Package Names in Outbound Registry URLs and Missing Input Validation on Git Subpath/Branch & Local Path
2. **Original Severity:** Medium
3. **Revised Severity:** **Low** *(downgraded from Medium)*
4. **Verification Status:** **PARTIALLY CONFIRMED**
5. **Relevant Files & Lines:**
   - [registry-client.ts:71, 90, 114](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/registry-client.ts#L71)
   - [git-source-fetcher.ts:73-109, 174, 191](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L73-L109)
   - [dependency-targets.store.ts:144-156](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-targets.store.ts#L144-L156)
   - [local-path.ts:16-40](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/local-path.ts#L16-L40)
6. **Actual Execution Path:**
   - Unvalidated `composer.json` / `go.mod` names are interpolated into hardcoded `https://repo.packagist.org/p2/${packageName}.json` and `https://proxy.golang.org/${encoded}/...` URLs.
   - `validateGitSubpath` does not check `hasControlChars`, allowing `\n` into `git sparse-checkout set --no-cone ...patterns`.
   - `validateTargetSourceFields` persists `branch` without calling `validateGitBranch`, **but** `fetchGitSource:174` *does* call `validateGitBranch` before invoking `git` (mitigating scan-time flag injection).
   - `resolveAndValidateLocalPath` does not reject `\0`, **but** Node's `fs` rejects NUL bytes safely at scan time.
7. **Evidence:** Verified all 4 paths in code + tested sparse-checkout newline behavior empirically against `/usr/bin/git` (`2.43.0`). **Why PARTIALLY CONFIRMED:** (a) The original report's exploit payload `subpath: "a\n/\nb"` did **not** check out extra files (`/` alone matches nothing in git sparse-checkout), whereas `subpath: "a\n/sub/\nb"` *did* check out `sub/deep.txt`; (b) the report cited `branch: "--upload-pack=x"` without noting that `fetchGitSource:174` already blocks leading `-` before `git` runs.
8. **Verification Method:** Static code trace + empirical `/usr/bin/git` sparse-checkout test in `/tmp`.
9. **Reproduction Result:**
   - `git sparse-checkout set --no-cone '/a\n/\nb/go.mod'` → `other.txt = False`, `sub/deep.txt = False` (**not reproduced** with original payload).
   - `git sparse-checkout set --no-cone '/a\n/sub/\nb/go.mod'` → `sub/deep.txt = True` (**reproduced** with concrete directory line).
10. **Assumptions & Limitations:** Registry requests target hardcoded public read-only hosts without credentials; sparse-checkout injection requires an authenticated operator who already controls `subpath` and cannot inject glob wildcards (`*?[]!`).
11. **Revised Impact & Exploitability:** **Low.** No RCE, no credential leak, no SSRF to internal hosts; limited to path/query manipulation on public registries, checking out extra known directories in a repo temp dir, and CRUD-vs-scan validation inconsistency.
12. **Updated Recommendation:** Strictly validate Packagist and Go module names before registry fetches, reject control chars (`<= 0x1f`, `0x7f`) in `validateGitSubpath`, reject `\0` in `resolveAndValidateLocalPath`, and call `validateGitBranch` in `validateTargetSourceFields`.

---

## D. False Positives and Incorrect Conclusions

There were **0 complete False Positives** (every one of the 16 original findings points to a real underlying code defect or architectural gap). However, independent verification corrected **five inaccurate or overstated conclusions** in the original report:

1. **Finding 1 — `/proc/self/environ` secret leakage via `JSON.parse`:** The original audit implied symlinking `package.json -> /proc/self/environ` could leak `BETTER_AUTH_SECRET` / `AUTH_OWNER_PASSWORD` via `JSON.parse` `SyntaxError`. In Node 24/V8, `JSON.parse` only quotes ~10 leading characters around the failure offset (typically `PATH=...`), not arbitrary env vars. The real high-impact file-read vector is `go.sum` (which ingests every ≥3-token line verbatim into DB + OSV, including text chunks of `appuser`-owned `/app/data/auth.db`) and valid JSON files.
2. **Finding 6 — `GO-*` advisories publishing CVSS in `detail.severity[]`:** The original audit assumed parsing `detail.severity[]` would classify Go (`GO-*`) advisories. Many `GO-*` records in OSV omit *both* `database_specific.severity` and `detail.severity[]` (CVSS resides on aliased `CVE-*`/`GHSA-*` records), making the original fix incomplete.
3. **Finding 10 — `parseGoMod` "ignores" single-line `require ( ... )`:** Traced at [go-manifest-parser.ts:57-66](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/go-manifest-parser.ts#L57-L66), it does not ignore it — it matches `^require\s+` and produces a corrupted dependency `{ name: '(', version: '<module>' }`.
4. **Finding 11 — Cross-process `createRunningScan` concurrency:** Because the very first statement inside `db.transaction` ([dependency-scans.store.ts:69](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependency-scans.store.ts#L69)) is an `UPDATE`, SQLite WAL upgrades to a write lock before `SELECT`, preventing duplicate inserts from concurrent `createRunningScan` calls. The missing partial unique index is still worthwhile defense-in-depth, and the delete/edit/stale-timeout/archive races remain fully valid.
5. **Finding 12 — Sparse-checkout payload `"a\n/\nb"` and `branch: "--upload-pack=x"`:** Empirically tested, `"a\n/\nb"` matches zero extra files (requires a real path line like `"a\n/sub/\nb"`), and `fetchGitSource:174` already blocks leading `-` on `branch` before invoking `git`, preventing scan-time flag injection.

---

## E. Severity Adjustments

| Finding | Original | Revised | Justification |
| --- | --- | --- | --- |
| **Finding 6** | High | **Medium** | Advisories are still detected, persisted, displayed in the Vulnerabilities tab, included in `totalVulns`, and filterable via `severity=any` / `severity=unknown`; GHSA advisories (covering most npm/Packagist CVEs) are unaffected. Impact is misclassified severity/KPI breakdown rather than completely dropped vulnerabilities (unlike Finding 4). |
| **Finding 12** | Medium | **Low** | `fetchGitSource:174` already blocks `branch` flag injection at scan time; Node `fs` blocks NUL bytes; registry URL interpolation only hits hardcoded public unauthenticated endpoints (`repo.packagist.org`, `proxy.golang.org`); and sparse-checkout newline injection requires an authenticated user and cannot use wildcards. |

---

## F. Duplicate and Related Findings

No two original findings are pure duplicates, but several share root causes and should be remediated together:

- **SSRF Protection Gaps (`Finding 2` + `NEW-1`):** `Finding 2` is an SSRF bypass in `git-source-fetcher.ts` (redirects + DNS rebinding), while `NEW-1` is a direct SSRF bypass in shared `platform/security/ssrf-guard.ts` (hex IPv4-mapped IPv6). Fix both together so `SSRF_GUARD_ENABLED=true` is actually enforceable.
- **Git Subprocess & Input Hardening (`Finding 1` + `Finding 2` + `Finding 12` + `Finding 14` + `NEW-5`):** All stem from `git-source-fetcher.ts` invoking `git` without restrictive flags/env (`core.symlinks=false`, `http.followRedirects=false`, `GIT_ALLOW_PROTOCOL=http:https`, minimal env, control-char rejection on `repo_url`/`subpath`, CRUD-time `validateGitBranch`). Consolidate into one hardened Git runner + URL/ref/subpath validator.
- **Ecosystem Manifest & Lockfile Accuracy (`Finding 4` + `Finding 10` + `NEW-2` + `NEW-6`):** All reflect handwritten parser edge cases (`pnpm-lock.yaml` multi-doc, monorepo root lockfile, `go.mod`/`go.sum`, `package-lock.json` nested/aliases, `composer.json`/`composer.lock` case sensitivity, `yarn.lock` workspace/aliases).
- **OSV Advisory Enrichment (`Finding 6` + `Finding 8` [OSV detail] + `Finding 14` [`reference_url`] + `NEW-3`):** All live in `osv-client.ts` (severity parsing + alias fallback, failing on systemic detail outages, URL scheme validation, and range-aware `extractFixedVersion`).
- **Scan Lifecycle & State Integrity (`Finding 7` + `Finding 11` + `Finding 13`):** All live in `dependency-scans.store.ts` / `scanner.service.ts` / `scheduler.ts` (preserving last success on prune, atomic completion guards + partial unique index, target delete/edit/archive handling, shutdown abort & orphan reconciliation).

---

## G. Newly Discovered Findings

### NEW-1: Direct SSRF Guard Bypass via Hex-Serialized IPv4-Mapped IPv6 Addresses (`[::ffff:127.0.0.1]`, `[::ffff:169.254.169.254]`)

- **Severity:** High
- **Category:** Security
- **Location:**
  - [ssrf-guard.ts:27-49, 82-141](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/platform/security/ssrf-guard.ts#L27-L49) (`stripIPv4Mapped`, `isIPv6Blocked`, `validateHostNotSSRF`, `validateUrlNotSSRF`)
  - Reached via [git-source-fetcher.ts:120-131](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L120-L131) and [dependencies.routes.ts:44, 63](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependencies.routes.ts#L44) (plus Backup/Webhook/Uptime callers of `validateUrlNotSSRF`)
- **Current behavior:** `validateUrlNotSSRF` parses URLs with Node's WHATWG `new URL(url)` and passes `parsed.hostname` to `validateHostNotSSRF`. Per WHATWG URL §3.5, `new URL('http://[::ffff:127.0.0.1]:3000/repo.git').hostname` normalizes the IPv4-mapped IPv6 literal to hexadecimal `"[::ffff:7f00:1]"` (and `[::ffff:169.254.169.254]` → `"[::ffff:a9fe:a9fe]"`). `stripIPv4Mapped` checks `isIP(ip.slice('::ffff:'.length)) === 4`, which returns `0` for `'7f00:1'`, leaving `'::ffff:7f00:1'` intact. `isIP('::ffff:7f00:1')` returns `6`, and `isIPv6Blocked` checks only `::`, `::1`, `fc*`, `fd*`, `fe8*`–`feb*` — returning `false`. (Additionally, `isIPv6Blocked` does not block IPv4-compatible `::7f00:1` or NAT64 `64:ff9b::` ranges.)
- **Problem:** Any IPv4 loopback, RFC1918, or cloud-metadata address encoded as an IPv4-mapped IPv6 literal (`http://[::ffff:127.0.0.1]:3000/...`, `http://[::ffff:169.254.169.254]/...`, `http://[::ffff:10.0.0.1]/...`) completely bypasses `validateUrlNotSSRF` even when `SSRF_GUARD_ENABLED=true`.
- **Impact:** Direct SSRF against localhost services, cloud metadata endpoints, and internal Docker/VPC services — not only in Dependency Tracking Git targets, but across **every** feature relying on `validateUrlNotSSRF`.
- **Exploitability:** **Trivial for any authenticated user** — requires zero external infrastructure, zero HTTP redirects, and zero DNS rebinding. Simply submit `repo_url: "http://[::ffff:127.0.0.1]:3000/repo.git"` or `"http://[::ffff:169.254.169.254]/latest/meta-data/"` to `POST /api/dependencies/projects/:id/targets` and trigger a scan. On Linux dual-stack sockets, `libcurl`/`git` connects directly to the mapped IPv4 address.
- **Recommendation:** Parse IPv6 addresses into 128-bit numeric/hex-group form in `ssrf-guard.ts` so `::ffff:xxxx:yyyy` (both dotted-quad and hex forms) is converted to its underlying IPv4 address and checked against `BLOCKED_RANGES`, and block IPv4-compatible (`::/96`), NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`), 6to4 (`2002::/16`), Teredo (`2001:0000::/32`), and multicast (`ff00::/8`).
- **Verification:** Add unit tests in [ssrf-guard.test.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/platform/security/ssrf-guard.test.ts) asserting `validateUrlNotSSRF` rejects `http://[::ffff:127.0.0.1]:3000/`, `http://[::ffff:7f00:1]/`, `http://[::ffff:169.254.169.254]/`, and `http://[::ffff:10.0.0.1]/`.

---

### NEW-2: Case-Sensitive Package Name Matching in `mergePhpDependencies` Breaks Direct Classification and Creates Duplicate Package Rows

- **Severity:** Medium
- **Category:** Business Logic
- **Location:** [php-manifest-parser.ts:48-55, 124-160](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/php-manifest-parser.ts#L124-L160) (`parseComposerJson`, `mergePhpDependencies`)
- **Current behavior:** `mergePhpDependencies` indexes `directDeps` by exact case (`directByName = new Map(directDeps.map((dep) => [dep.name, dep]))`) and matches locked packages via `directByName.get(pkg.name)`.
- **Problem:** Composer package names are case-insensitive (`composer.json` may declare `"Acme/MixedCase": "^1.0"` while `composer.lock` normalizes to `"acme/mixedcase"`). When casing differs between `composer.json` and `composer.lock`, the locked entry is misclassified as `isDirect: false` (never checked for updates), AND the fallback loop (lines 151–160) inserts a **duplicate** direct package using the un-locked `composer.json` specifier version (`1.0.0`) instead of the installed locked version.
- **Impact:** Duplicate rows in `dependency_packages`, false outdated counts (comparing constraint lower bound instead of locked version), and duplicate/wrong-version OSV queries.
- **Exploitability:** N/A (organic bug on mixed-case PHP manifests; masked because `scanner-php.test.ts:220-266` tested mixed-case only without `composer.lock`).
- **Recommendation:** Normalize PHP package names to lowercase (`name.trim().toLowerCase()`) in both `parseComposerJson` and `parseComposerLock` (which also resolves the Packagist uppercase URL bug in Finding 10).
- **Verification:** Add a test in `scanner-php.test.ts` with `composer.json` requiring `"Acme/MixedCase": "^1.0"` and `composer.lock` containing `"acme/mixedcase": "v1.4.2"`; assert exactly 1 direct package at `1.4.2`.

---

### NEW-3: `extractFixedVersion` in `osv-client.ts` Returns First Fixed Event Across All Range Types (Including Git Commit Hashes and Unrelated Branches)

- **Severity:** Medium
- **Category:** Business Logic
- **Location:** [osv-client.ts:47-55](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/osv-client.ts#L47-L55) (`extractFixedVersion`)
- **Current behavior:** `extractFixedVersion` returns the very first `event.fixed` found in `vuln.affected[].ranges[].events[]` without checking `range.type` or comparing against `installed_version`.
- **Problem:** OSV advisories frequently include `GIT` ranges (where `event.fixed` is a 40-character Git commit hash) alongside `SEMVER`/`ECOSYSTEM` ranges, or multiple major-branch ranges (e.g., `1.x` fixed in `1.4.2` and `2.x` fixed in `2.1.0`). Returning the first `event.fixed` unconditionally can display a raw commit SHA or advise downgrading to an older major branch (`1.4.2` when `2.0.1` is installed).
- **Impact:** Misleading remediation guidance in the Vulnerabilities UI.
- **Exploitability:** N/A (business logic defect).
- **Recommendation:** Filter ranges to `range.type === 'SEMVER' || range.type === 'ECOSYSTEM'` (and matching `affected.package.ecosystem`), ignore non-version commit hashes, and pick the lowest `fixed` version strictly greater than `installed_version` (when SemVer-comparable).
- **Verification:** Unit-test `extractFixedVersion` with (a) a `GIT` range preceding a `SEMVER` range, and (b) multi-branch `1.4.2` / `2.1.0` ranges against installed `2.0.1`.

---

### NEW-4: `PUT /api/dependencies/targets/:targetId` Runs Live DNS/SSRF Validation Even When `repo_url` Is Unchanged (and `POST` Runs SSRF Before Project Check)

- **Severity:** Low
- **Category:** Reliability / Business Logic
- **Location:** [dependencies.routes.ts:40-47, 57-67](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/dependencies.routes.ts#L40-L67)
- **Current behavior:** On `PUT /targets/:targetId`, whenever `nextSourceType === 'git' && nextRepoUrl`, the route unconditionally awaits `validateGitRepoUrlNotSSRF(nextRepoUrl)` even if `input.repo_url` was not provided. On `POST /projects/:projectId/targets`, `validateGitRepoUrlNotSSRF` runs before `createTarget` checks `assertProjectModifiable(projectId)`.
- **Problem:** If a Git host suffers a DNS outage (`ENOTFOUND`/`EAI_AGAIN`), operators cannot edit the target to pause its `schedule` (`daily` → `manual`), rename it, or change `branch`/`git_credential_id` — the `PUT` fails with HTTP `400`. On `POST`, invalid/archived project IDs still trigger outbound DNS lookups.
- **Impact:** Operational friction during Git host outages and minor wasted DNS lookups on rejected `POST` requests.
- **Exploitability:** N/A (operational reliability flaw).
- **Recommendation:** On `PUT`, call `validateGitRepoUrlNotSSRF` only when `input.repo_url !== undefined` or `input.source_type === 'git'` (switching from `local` to `git`); on `POST`, call `assertProjectModifiable(projectId)` before `validateGitRepoUrlNotSSRF`.
- **Verification:** Mock `dns.lookup` to reject with `ENOTFOUND` and verify `PUT /targets/:id` with `{ schedule: 'manual' }` succeeds with `200`; verify `POST` on an archived project returns `400` without calling DNS.

---

### NEW-5: `validateGitRepoUrl` Returns Un-Normalized `trimmed` String Allowing Embedded `\t`/`\r`/`\n`

- **Severity:** Low
- **Category:** Security / Input Validation
- **Location:** [git-source-fetcher.ts:39-63](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/git-source-fetcher.ts#L39-L63) (`validateGitRepoUrl`)
- **Current behavior:** `validateGitRepoUrl` validates `new URL(trimmed)` and returns `trimmed` verbatim without calling `hasControlChars(trimmed)`.
- **Problem:** Per the WHATWG URL Standard, `new URL()` silently strips ASCII `\t`, `\r`, and `\n` before parsing — so `"https://github.com/org/repo\n.git"` passes `new URL(trimmed)` and is persisted and passed raw (with the newline still present) to `git clone -- <repoUrl>`, while `buildGitEnv` derives `origin` from `new URL(repoUrl).origin` (which strips them).
- **Impact:** Malformed URLs with control characters bypass validation and cause inconsistent URL handling between `buildGitEnv` and `git clone`.
- **Exploitability:** Authenticated user submitting `repo_url` with embedded `\r`/`\n`/`\t`.
- **Recommendation:** Reject `hasControlChars(trimmed)` in `validateGitRepoUrl` (matching `validateGitBranch`).
- **Verification:** Unit-test `validateGitRepoUrl('https://github.com/org/repo\n.git')` throws `400 AppError`.

---

### NEW-6: `parseYarnLock` Ingests Yarn Berry `workspace:` Local Entries (`0.0.0-use.local`) and Misidentifies `npm:` Aliases

- **Severity:** Low
- **Category:** Business Logic
- **Location:** [node-manifest-parser.ts:201-255](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/modules/dependencies/node-manifest-parser.ts#L201-L255) (`extractYarnPackageName`, `parseYarnLock`)
- **Current behavior:** `parseYarnLock` parses Yarn v2+ (Berry) entries including `"my-app@workspace:."` (`version: 0.0.0-use.local`), storing the local workspace itself as a package and sending it to OSV.dev. For Yarn aliases (`"my-alias@npm:lodash@^4.17.21":`), `extractYarnPackageName` extracts `"my-alias"` instead of `"lodash"`.
- **Problem:** Pollutes package snapshots with bogus `0.0.0-use.local` workspace rows and misses CVEs on Yarn-aliased packages.
- **Impact:** Minor noise on Yarn Berry workspaces and missed CVEs on aliased Yarn dependencies.
- **Exploitability:** N/A (business logic defect).
- **Recommendation:** Skip `@workspace:` headers / `0.0.0-use.local` versions in `parseYarnLock`, and extract the real package name from `@npm:<real-pkg>@` when present in header or `resolution:`.
- **Verification:** Add Yarn Berry fixture test with a `@workspace:.` entry and an `@npm:lodash@^4.17.21` alias.

---

## H. Updated Risk Assessment

- **Confirmed Critical/High Risks (Immediate Attention):**
  1. **Direct SSRF Bypass (`NEW-1`) + Redirect/DNS-Rebinding SSRF (`Finding 2`):** `SSRF_GUARD_ENABLED=true` can be bypassed directly via `[::ffff:127.0.0.1]` / `[::ffff:169.254.169.254]` (zero external infra, workspace-wide across all domains) or via HTTP 302 redirects in `git`.
  2. **Arbitrary Container File Read (`Finding 1`):** Unauthenticated supply-chain vector (malicious commit in any tracked repo) or authenticated bypass of disabled `DEPENDENCY_LOCAL_ROOTS` via Git/local symlinks.
  3. **Plaintext `Git Credential` PAT Theft (`Finding 3`):** Defeats Secret Masking in `AUTH_MODE=full` or post-session-compromise; permits cleartext `http://` PAT transmission.
  4. **Silent Total Failure on Modern `pnpm-lock.yaml` & Monorepos (`Finding 4`):** Confirmed on this repo's own lockfile; 100% of transitive CVEs missed.
  5. **Container OOM Crashes (`Finding 5`):** Full npm packuments at concurrency 6 in a `256M` `scheduler` container threaten Backup, Uptime, and Dependency stability.
- **Confirmed Medium Risks (Integrity, Accuracy, Reliability):**
  - 30-scan pruning zeroing out dashboards (`Finding 7`), transient registry outages wiping outdated counts + misleading `"Up to date"` UI (`Finding 8`), Nginx 60s timeout on manual scans (`Finding 9`), OSV severity misclassification including `GO-*` alias gap (`Finding 6`), OSV `extractFixedVersion` range bug (`NEW-3`), Go/Node/PHP parser bugs (`Finding 10` + `NEW-2`), scan delete/edit/stale/archive races (`Finding 11`), and shutdown process/temp-dir/stuck-scan leaks (`Finding 13`).
- **Mitigated / Nuanced Items:**
  - `branch` flag injection at scan time is already mitigated by `fetchGitSource:174` (only CRUD persistence is unvalidated — `Finding 12` downgraded to Low).
  - Cross-process `createRunningScan` calls are already WAL-serialized by the leading `UPDATE` (`Finding 11`).
  - React 19 natively blocks `javascript:` URLs in `href` (`Finding 14` remains Low defense-in-depth).
- **Non-Issues Confirmed Safe:**
  - Route authentication & CSRF: All `/api/dependencies/*` and `/api/git-credentials/*` routes enforce `requireAuth` (session + trusted `Origin`/`Sec-Fetch-Site` on mutating methods); Backup Keys and Agent Keys are excluded.
  - Encryption at rest & Secret Masking in REST responses: `git_credentials.token_encrypted` uses AES-256-GCM and responses never return plaintext/ciphertext (only broken via `Finding 3`'s scan exfiltration path).

---

## I. Revised Action Plan

### P0 — Immediate Critical Remediation
1. **Fix Direct IPv4-Mapped IPv6 SSRF Bypass (`NEW-1`)** in [ssrf-guard.ts](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/src/platform/security/ssrf-guard.ts) — high blast radius across Dependencies, Backups, Webhooks, and Uptime.
2. **Harden Git Execution Against Symlinks & Redirect SSRF (`Finding 1`, `Finding 2`, `NEW-5`):** Add `-c core.symlinks=false`, `-c http.followRedirects=false`, `GIT_ALLOW_PROTOCOL=http:https`, `realpathSync` verification on `subpath`, `O_NOFOLLOW`/realpath-verified bounded file reads in `scanner.service.ts`, control-char rejection on `repo_url`/`subpath`, and sanitized JSON parse errors.
3. **Bind `Git Credential` to Allowed Origin/Host & Require HTTPS (`Finding 3`):** DB migration + schema + UI + enforcement in `validateTargetSourceFields` and `buildGitEnv`.
4. **Prevent OOM Crashes (`Finding 5`):** Switch npm fetch to `Accept: application/vnd.npm.install-v1+json`, enforce file & HTTP response byte caps, add a global scan concurrency semaphore, and add a dedicated manual-scan rate limiter.

### P1 — High-Priority Remediation
5. **Fix Multi-Document `pnpm-lock.yaml` & Monorepo Root Lockfile Resolution (`Finding 4`).**
6. **Fix OSV Severity Parsing (`detail.severity[]` + `aliases` Fallback) and Range-Aware `extractFixedVersion` (`Finding 6`, `NEW-3`).**
7. **Protect Last Successful Scan from 30-Scan Pruning (`Finding 7`).**
8. **Fail Scans on Systemic Registry/OSV-Detail Outages & Fix UI `"Up to date"` Label (`Finding 8`).**
9. **Fix Nginx 60s Timeout on Manual Scans (`Finding 9`):** Add `proxy_read_timeout 5m;` in `nginx.conf` and `nginx.prod.conf` immediately; optionally move to async `202` + polling.
10. **Fix Go/Node/PHP Parser & Packagist Bugs (`Finding 10`, `NEW-2`, `NEW-6`):** `go.mod` build-list + single-line `require (...)` fix, Node top-level vs nested direct matching + `npm:` aliases, lowercase PHP names across `composer.json`/`composer.lock`/Packagist URL, `semver.ts` `|` & wildcard fallback, Yarn Berry workspace/alias handling.
11. **Harden Scan Lifecycle & Concurrency Guards (`Finding 11`):** Partial unique index (`WHERE status = 'running'`), `AND status = 'running'` completion guard, safe target-delete/edit handling, and `archivedAt === null` check on scheduled scans. *(Batch DB migration with P0 #3 if releasing together.)*

### P2 — Important Improvements
12. **Graceful Shutdown & Orphan Reconciliation (`Finding 13`):** Thread `AbortSignal` into `runGit`, reconcile stale `running` scans and `/tmp/meeatwork-dep-git-*` dirs on startup/scheduler tick, and add retry backoff for failed `weekly` scans.
13. **Input & Defense-in-Depth Hardening (`Finding 12`, `Finding 14`, `NEW-4`):** Validate Packagist/Go names before registry URL construction, call `validateGitBranch` on CRUD, reject `\0` in `local-path.ts`, validate `http:`/`https:` on OSV `reference_url`, minimal `git` env (`GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`), redact container realpaths in errors, and skip DNS/SSRF lookup on `PUT` when `repo_url` is unchanged.
14. **Frontend State, UX & API Contract Fixes (`Finding 15`):** `Set<number>` scanning state, debounced global search, `AbortController` in `useProjectDependencies`, snapshot refresh + `router.invalidate()` on mutations, Dependencies tile in `ProjectOverviewTab`, `${name}@${version}` scope map, and unified `latest_scan` vs `latest_success_scan` fields.

### P3 — Optional Enhancements
15. **Query, Schema & Convention Cleanups (`Finding 16`):** SQLite window-function queries to eliminate N+1 and double full-history reads, `CHECK` constraints, export overview API/types via `@/features/dependencies` barrel, relabel `"Branch or tag (optional)"`, validate absolute `DEPENDENCY_LOCAL_ROOTS` at boot, and add target deep-linking from Global Overview.

---

## J. Remaining Uncertainties

- **Existing Vitest test baseline (verified after enabling Node 24.24.0 + pnpm 12.15.0):**
  - Backend (`src/modules/dependencies/` + `src/platform/security/ssrf-guard.test.ts`): **9/9 files, 52/52 tests passed**.
  - Frontend (`src/features/dependencies/`): **6/6 files, 24/24 tests passed**.
- **Live external service behavior:** Exact live responses of `registry.npmjs.org`, `proxy.golang.org`, `repo.packagist.org`, `api.osv.dev` (specifically which `GO-*` advisories omit `severity[]`), and third-party Git hosts were verified from protocol specifications and code logic rather than live HTTP requests.
- **Production container image (`node:24-slim`) runtime packages:** Exact installed `git`/`libcurl` version and whether `ca-certificates` is pulled in transitively via `apt-get install --no-install-recommends tini curl git` ([Dockerfile:26](file:///home/atwork/workspace/meeatwork-workspace-next-express/apps/backend/Dockerfile#L26)) were not inspected inside a built Docker image.
- **Operator local Compose overrides (`compose.local.yaml`):** Gitignored and unavailable; bind-mount flags (such as `:ro` on `DEPENDENCY_LOCAL_ROOTS` across both `backend` and `scheduler`) could not be verified.

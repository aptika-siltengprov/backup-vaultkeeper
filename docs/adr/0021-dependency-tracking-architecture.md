# Dependency Tracking Architecture: Pure-TS Parsers, Git Sparse Checkout, and Allowlisted Local Roots

Dependency Tracking (`apps/backend/src/modules/dependencies/`) inspects Go, PHP, and Node projects using pure TypeScript manifest/lockfile parsers, direct HTTP calls to public registries (`proxy.golang.org`, `repo.packagist.org`, `registry.npmjs.org`), and the OSV.dev batch API rather than installing Go, PHP, Composer, or package-manager CLIs in the backend Docker image. Source files are acquired either via `git` CLI shallow sparse checkout (`--depth=1 --filter=blob:none --no-checkout`) with reusable encrypted HTTPS PATs (`Git Credential`) or from local directories strictly validated against `DEPENDENCY_LOCAL_ROOTS`, and scheduled scans run inside the existing `scheduler` process with latest-snapshot storage plus a compact scan history log.

## Considered Options

- **Dependency inspection engine (pure TypeScript + HTTP APIs vs. container toolchains)**:
  - *Install `go`, `php`, `composer`, `npm`/`pnpm`/`yarn` in Docker and shell out (rejected)*: Bloats the `node:24-slim` production image, increases attack surface (e.g., arbitrary package scripts), slows scans, and complicates sandboxing.
  - *Pure TypeScript parsers + public HTTP registries + OSV.dev (chosen)*: Keeps the container lean and deterministic, eliminates untrusted code execution during scans, and unifies CVE lookup across all three ecosystems via OSV.dev's batch API. Trade-off: private registries are not supported in v1, and lockfile parsers must be maintained in-repo.
- **Git file acquisition (`git` CLI shallow sparse checkout vs. per-provider REST APIs)**:
  - *Git Host REST APIs (rejected)*: Requires maintaining separate adapters for GitHub, GitLab, Gitea/Forgejo, and Bitbucket and excludes generic self-hosted Git servers.
  - *`git` CLI shallow sparse checkout (chosen)*: One uniform implementation across every Git host with minimal bandwidth (only manifest and lockfile blobs fetched), at the small cost of adding `git` to the backend Docker image. HTTPS PAT only in v1 avoids SSH `known_hosts` and key management complexity (consistent with ADR-0010).
- **Local filesystem access (allowlisted `DEPENDENCY_LOCAL_ROOTS` vs. unrestricted paths)**:
  - *Unrestricted absolute paths (rejected)*: Allows authenticated requests to probe arbitrary host or container paths.
  - *Operator-configured `DEPENDENCY_LOCAL_ROOTS` validated via `safeJoin` (chosen)*: Disabled by default when unset; operators explicitly opt in by bind-mounting workspace directories and declaring allowed roots.
- **Execution & storage (existing `scheduler` + latest snapshot vs. dedicated worker + full historical snapshots)**:
  - *Dedicated dependency-worker container & full per-scan package history (rejected)*: Adds a fourth Node container to Compose for low-frequency daily/weekly scans and grows SQLite rapidly with redundant package rows.
  - *Existing `scheduler` process + latest full snapshot + compact scan history (chosen)*: Reuses the existing scheduler infrastructure (ADR-0011) and keeps SQLite compact while preserving recent scan diagnostics and last-known-good snapshots on transient failures.

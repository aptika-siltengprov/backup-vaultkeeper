# 03: Fix Ecosystem Parsers for Multi-Doc pnpm, Monorepos, Go, Node, Yarn, PHP, and SemVer

**What to build:** Fix all confirmed pure-TypeScript manifest, lockfile, SemVer, and outbound package-name bugs across Node, Go, and PHP so **Dependency Scans** report complete, accurate direct and transitive dependencies without false-positive CVEs or missed packages.

**Blocked by:** 01: Harden SSRF Guard, Git Subprocess, File Containment, and Input Validation

**Status:** ready-for-agent

- [ ] `pnpm-lock.yaml` parsing iterates across all YAML documents' `packages:` sections (skipping package-manager-only documents), supports pnpm v5 `/pkg/ver` keys, and derives pnpm v9 `dev` scope from `importers:`, verified against a multi-document pnpm v12 fixture matching modern pnpm output.
- [ ] Node **Dependency Targets** configured with a monorepo `subpath` include workspace root lockfiles in Git sparse-checkout patterns and walk up to the bounded repo/allowed root when no lockfile exists inside the subdirectory.
- [ ] Go parsing handles single-line `require ( pkg v1.0.0 )` without emitting corrupted entries, applies `replace` directives, treats `go.mod` (`require` + `// indirect`) as the authoritative build list, and ignores superseded `/go.mod`-only `go.sum` checksum lines for modules already resolved in `go.mod`.
- [ ] Node `package-lock.json` parsing distinguishes top-level direct packages from nested transitive versions of the same package (preventing inflated direct/outdated counts) and honors `npm:` package aliases for accurate vulnerability lookups.
- [ ] Yarn Berry lockfile parsing skips `@workspace:` / `0.0.0-use.local` local workspace entries and extracts real package names from `@npm:` aliases.
- [ ] PHP package names are normalized to lowercase across `composer.json`, `composer.lock`, and outbound Packagist `/p2/` requests so mixed-case dependencies match without duplicate rows or 404 lookup failures.
- [ ] Outbound Go module paths and Packagist package names are strictly validated before building registry URLs, and fallback SemVer specifier parsing handles `|` union constraints and `x`/`*` wildcards.
- [ ] Scanner integration tests verify every fixed ecosystem case end-to-end against real SQLite and temporary fixture directories.

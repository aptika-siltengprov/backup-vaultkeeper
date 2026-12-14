---
name: release
description: Cut a repo-wide SemVer release from master: run quality gates, bump version, update CHANGELOG.md, tag, push, and publish a GitHub Release. Use when asked to cut or publish a release.
---

Cut a single repo-wide SemVer release from `master`, gated on a green verification pass and explicit user approval before mutating git history or publishing.

## Steps

### 1. Preflight

Verify repository and GitHub CLI state before running checks:

```bash
git fetch --tags origin
git branch --show-current
git status --porcelain
git rev-list --left-right --count HEAD...origin/master
gh auth status
```

**Done when:** on `master`, `git status --porcelain` is empty, `HEAD` is in sync with `origin/master` (`0	0`), and `gh auth status` exits `0`. Stop and report the exact blocker if any check fails.

### 2. Quality Gate

Run the full verification suite across both workspace apps without modifying tracked files:

```bash
make check
make test
make build
```

**Done when:** every command exits `0` with zero errors and zero test failures, and `git status --porcelain` remains empty. On any failure, stop the release and report the failing check so it can be fixed on `master` first.

### 3. Compute Version & Changelog

Inspect existing tags with `git tag -l 'v*' --sort=-v:refname`:

- **First release** (no `v*` tag): target `0.1.0` unless the user specifies another version. Summarize the initial release in `CHANGELOG.md`.
- **Subsequent release**: inspect `git log <last-tag>..HEAD --format='%H%x1f%s%x1f%b%x1e'`. Stop if there are zero commits since `<last-tag>`. Compute the next version from [SemVer Rules](#semver-rules) unless the user specifies an explicit version or bump type (`patch`, `minor`, `major`, or pre-release).

Draft the `CHANGELOG.md` entry in Keep a Changelog format (`Breaking Changes`, `Features`, `Fixes`, `Security`, and any notable `Performance` / `Migrations` / `Configuration` items) using `GLOSSARY.md` domain terms, ISO date (`YYYY-MM-DD`), and a GitHub compare link (`v<prev>...v<next>`).

**Done when:** `vX.Y.Z` exists neither locally nor on `origin`, and every user-facing commit since `<last-tag>` is accounted for in the drafted entry.

### 4. Approval Checkpoint

Present the release plan to the user and wait for explicit confirmation:

- Version bump (`v<prev>` -> `v<next>`, or initial `vX.Y.Z`) and rationale.
- Full drafted `CHANGELOG.md` entry.
- Exact actions that will run on approval: update root `package.json` and `CHANGELOG.md`, commit `chore(release): vX.Y.Z`, create annotated tag `vX.Y.Z`, push to `origin/master`, and publish the GitHub Release.

**Done when:** the user explicitly approves. If the user requests changes to the version or notes, revise Step 3 and re-confirm.

### 5. Bump, Commit & Tag

1. Set `"version": "X.Y.Z"` in root `package.json` (single source of truth for the monorepo).
2. Prepend the approved entry to `CHANGELOG.md` (creating the file with a `# Changelog` header if absent).
3. Format touched files with Prettier (invoked via workspace package since Prettier is not installed at root):
   ```bash
   pnpm --filter meeatwork-backend exec prettier --write ../../package.json ../../CHANGELOG.md
   ```
4. Stage only `package.json` and `CHANGELOG.md`, then commit with Husky hooks running cleanly:
   ```bash
   git add package.json CHANGELOG.md
   git commit -m "chore(release): vX.Y.Z"
   ```
5. Create an annotated tag on the release commit:
   ```bash
   git tag -a vX.Y.Z -m "vX.Y.Z"
   ```

**Done when:** `HEAD` is `chore(release): vX.Y.Z`, `git status --porcelain` is empty, and annotated tag `vX.Y.Z` points to `HEAD`.

### 6. Push & Publish

Push the commit and annotated tag together, then publish the GitHub Release using the exact changelog section as notes:

```bash
git push origin master --follow-tags
gh release create vX.Y.Z --title "vX.Y.Z" --notes-file <temp-notes-file>
```

Pass `--prerelease` when `X.Y.Z` includes a pre-release identifier (e.g., `1.0.0-rc.1`). Delete `<temp-notes-file>` afterward.

**Done when:** `git ls-remote --tags origin vX.Y.Z` resolves to the pushed tag and `gh release view vX.Y.Z` succeeds. Report the release URL, tag, and commit SHA to the user.

## Reference

### SemVer Rules

Derived from Conventional Commits since `<last-tag>`:

| Highest commit signal                                    | While `0.x`                                      | At `>=1.0.0` |
| -------------------------------------------------------- | ------------------------------------------------ | ------------ |
| `feat!:` / `fix!:` / `security!:` / `BREAKING CHANGE:`   | `minor` (promote to `1.0.0` only when user asks) | `major`      |
| `feat:`                                                  | `minor`                                          | `minor`      |
| `fix:`, `security:`, `perf:`, `revert:`, or other change | `patch`                                          | `patch`      |

### Release Guardrails

- **Immutable tags:** published tags stay fixed. Ship a new patch release to fix a broken release rather than moving or deleting a tag.
- **Clean gates and hooks:** run every quality check and Husky hook cleanly; fix failures on `master` rather than passing `--no-verify` or `--force`.
- **Client API compatibility:** call out any breaking change to the client-app backup protocol (`CLIENT.md`) under `Breaking Changes` so operators update client apps alongside the server.
- **Migrations & config:** highlight SQLite schema changes in `apps/backend/src/db-init-service.ts` (note `make db-migrate` if manual pre-start migration is needed) and new or changed `.env.example` variables in the changelog entry.

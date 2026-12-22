# 01: Harden SSRF Guard, Git Subprocess, File Containment, and Input Validation

**What to build:** Close all SSRF, symlink file-read, Git subprocess, and input validation gaps across Dependency Tracking and the shared platform SSRF guard so untrusted repositories, local workspaces, and operator inputs cannot escape container or network boundaries.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The shared SSRF guard parses IPv6 literals into 128-bit numeric form, unpacks both dotted-quad and hex-serialized IPv4-mapped IPv6 addresses (`::ffff:xxxx:yyyy`) against blocked IPv4 ranges, and blocks IPv4-compatible IPv6 (`::/96`), NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`), 6to4 (`2002::/16`), Teredo (`2001:0000::/32`), and multicast (`ff00::/8`) ranges.
- [ ] Every Git subprocess invocation runs with `-c core.symlinks=false`, `-c http.followRedirects=false`, and `GIT_ALLOW_PROTOCOL=http:https`, and accepts an `AbortSignal` for cancellation.
- [ ] Git subprocesses receive a minimal allowlisted environment (`PATH`, `TMPDIR`, proxy/TLS variables, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS=echo`, `LC_ALL=C`) rather than spreading full process environment secrets.
- [ ] Resolved Git `subpath` directories are verified with realpath containment inside the temporary repository directory, and all manifest/lockfile reads (both Git and local targets) go through a shared regular-file reader enforcing `O_NOFOLLOW`, regular-file stat checks, realpath root containment, and a strict maximum file size cap.
- [ ] Malformed JSON parse errors and missing-manifest errors emit sanitized generic or target-relative messages without leaking raw file snippets or container realpaths into scan history.
- [ ] `Dependency Target` creation and update reject ASCII control characters in `repo_url` and `subpath`, reject NUL bytes in `local_path`, validate `branch` at CRUD time, validate `DEPENDENCY_LOCAL_ROOTS` entries as absolute paths at startup, check Project modifiability before running DNS/SSRF validation on `POST`, and skip live DNS/SSRF validation on `PUT` when `repo_url` is unchanged and `source_type` is not switching to `git`.
- [ ] Automated tests cover all new SSRF IPv6/special-range cases, CRUD input/DNS-ordering edge cases, and a real-`git` integration test against a temporary bare repository and local HTTP redirect stub verifying symlink rejection, redirect refusal, minimal env, and `AbortSignal` termination.

---
name: quick-change
description: Fast workflow for quick changes, light frontend changes, and simple fixes. Use when making small, localized edits, UI/copy tweaks, or straightforward fixes where running the full test suite is unnecessary.
---

# Quick Change

Execute small, localized edits with a tight verification loop using `make check` instead of the full test suite.

## Steps

1. **Apply the edit**: Modify only the files directly required by the change.
2. **Format**: Run `make format` so modified files match Prettier rules before checking.
3. **Targeted test (only when logic changes)**:
   - For copy, branding, styling, config, or docs: skip Vitest completely.
   - For a behavioral change in a file with a colocated `*.test.ts(x)`: run only that single test file:
     ```bash
     pnpm --filter <meeatwork-frontend|meeatwork-backend> exec vitest run <path-to-test>
     ```
4. **Code quality gate**: Run `make check` (`typecheck` + `lint` + `format-check`). Once `make check` exits `0`, stop—do not run `make test`.

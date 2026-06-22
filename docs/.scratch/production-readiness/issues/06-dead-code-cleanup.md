Status: ready-for-agent

## What to build

A housekeeping sweep of dead code, unused dependencies, typos, and stale metadata across both backend and frontend. No new features — just cleanup.

### Backend cleanup

**Dead exports to remove:**
- `listJobsByApp()` in `backup-jobs-service.ts` — near-duplicate of `listBackupJobsForApp()`, only used in tests (update tests to use `listBackupJobsForApp` instead)
- `validateTriggerToken()` in `apps-service.ts` — exported but never called by any route or middleware
- `BackupJobResponse` and `BackupJobWithTargetResponse` interfaces in `types/index.ts` — never imported by any source file
- Credential response schemas (`credentialS3Schema`, `credentialLocalSchema`, `credentialSftpSchema`, `credentialResponseSchema`) in `backup-jobs-schemas.ts` — defined but only used in tests (keep if tests still need them, remove the type exports if not)
- `AppKeyRow` interface in `types/index.ts` — only imported in test files

### Frontend cleanup

**Dead components and imports:**
- `nav-secondary.tsx` — component is never imported or rendered anywhere. Delete the file.
- `next-themes` in `package.json` — listed as a dependency but the app uses a custom `ThemeProvider`. Remove from dependencies.
- `'use client'` directives — found on multiple files. This is a Vite SPA, not Next.js; these directives have no effect. Remove all of them.

**Typos and stale metadata:**
- `nav-user.tsx`: `"Langguage English"` → `"Language English"`
- `index.html`: `<title>` still says "Grill on Scaffolding" → change to "MeeBackup" or the actual app name
- About page (`_auth/about.tsx`): says "React Router v7" → correct to "TanStack Router"; says "Lucide" → correct to "Remix Icons"
- Language menu item in `nav-user.tsx`: non-functional placeholder — either remove it entirely or add a "(coming soon)" label

**Utility consolidation:**
- Two date formatting utilities exist: `lib/date.ts` (uses `Intl.RelativeTimeFormat`) and `lib/formatters.ts` (`formatRelativeTime`). Both are used in different column definitions. Consolidate into one and update all imports.

### Tests

- After removing dead exports, run `make typecheck` and `make test` — both should pass with zero failures
- After consolidating date utilities, verify both the users table and backup jobs table still render relative times correctly
- After removing `'use client'` directives, verify no runtime or type errors

## Acceptance criteria

- [ ] `listJobsByApp()` removed; tests updated to use `listBackupJobsForApp()`
- [ ] `validateTriggerToken()` removed from `apps-service.ts`
- [ ] Unused type interfaces removed from `types/index.ts`
- [ ] `nav-secondary.tsx` deleted
- [ ] `next-themes` removed from frontend `package.json`
- [ ] All `'use client'` directives removed from frontend source files
- [ ] Typo "Langguage" fixed to "Language"
- [ ] `index.html` title updated to the actual app name
- [ ] About page tech references corrected (TanStack Router, Remix Icons)
- [ ] Language menu item removed or labeled as "coming soon"
- [ ] Date formatting utilities consolidated into one module
- [ ] `make typecheck` passes in both backend and frontend
- [ ] `make test` passes in both backend and frontend

## Blocked by

None - can start immediately

Status: ready-for-agent

## Parent

[App Keys PRD](../prd.md)

## What to build

Polish pass on the App Keys frontend to fix naming inconsistencies, UX gaps, accessibility issues, and minor bugs identified during review.

**Naming consistency:**
- Standardize on "App Keys" everywhere: update sidebar (`app-sidebar.tsx`), page headings, breadcrumbs, and documentation. The route path `/app-keys` and domain term "App Key" are already correct.

**Create Key dialog fixes:**
- Only call `router.invalidate()` on dialog close if a key was actually created (track via a flag, not on every close).
- Make the reveal warning banner dark-mode aware (use Tailwind `dark:` variants instead of hardcoded `bg-amber-50 text-amber-600`).
- Add clipboard fallback: if `navigator.clipboard.writeText` fails or is unavailable, select the input text and show a fallback message.

**Component consistency:**
- Replace the local `timeAgo()` in `app-keys-columns.tsx` with the shared `formatTimeAgo()` from `@/lib/date` so both the per-app and global key tables format relative times identically.
- Use `RiKey2Line` (or `RiLockLine`) icon instead of `RiKeyboardLine` for the sidebar "App Keys" entry.
- Align border-radius on loading/empty/error states between `$appId.tsx` and `app-keys/index.tsx` (use `rounded-md` consistently).

**Navigation and accessibility:**
- Replace `useNavigate()` with `<Link>` for "Manage Keys" in the apps list columns so users can middle-click or right-click → open in new tab.
- Add contextual `aria-label` to revoke buttons (e.g., `aria-label="Revoke key: {label}"`).
- Fix AbortController race in revocation handlers: abort the previous controller before assigning a new one.

**Service function robustness:**
- In `create-app-key.ts` and `revoke-app-key.ts`, move `response.json()` inside the `if (response.ok)` guard so non-JSON error pages (e.g., 502 HTML proxy page) don't throw parse errors.
- Add a configurable request timeout (e.g., 10s via `AbortSignal.timeout(10000)`) to prevent indefinite loading states.

## Acceptance criteria

- [ ] "Api Keys" → "App Keys" renamed in sidebar, headings, and breadcrumbs
- [ ] `router.invalidate()` only fires on dialog close if key was created
- [ ] Warning banner uses dark-mode-aware Tailwind classes
- [ ] Clipboard copy has fallback (select text + message)
- [ ] Per-app key table uses shared `formatTimeAgo()` utility
- [ ] Sidebar uses a key-appropriate icon (not keyboard)
- [ ] Border-radius consistent between detail and global pages
- [ ] "Manage Keys" uses `<Link>` instead of `useNavigate()`
- [ ] Revoke buttons have contextual `aria-label`
- [ ] AbortController race fixed in revocation handlers
- [ ] `response.json()` guarded by `response.ok` check in service functions
- [ ] Request timeout added to service function calls
- [ ] All existing tests pass

## Blocked by

None - can start immediately

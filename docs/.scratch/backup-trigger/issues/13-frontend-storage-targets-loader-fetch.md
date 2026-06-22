Status: wont-fix

## Resolution

**Decision**: Close without fixing. The proposed change would introduce regressions that outweigh the cosmetic benefit.

### Rationale

1. **Flash is cosmetic and rare** — The trigger button's disabled state (`!app.defaultStorageTargetId && activeTargets.length === 0`) only flashes in one edge case: app has no default target AND active targets exist. Lasts ~50ms, imperceptible to users.

2. **Performance regression** — Moving to the loader creates a network waterfall. Currently, `listStorageTargets()` fires in parallel with the loader's 3 promises (4 concurrent requests). In the loader, it either blocks first paint (if awaited) or requires nested `<Await>` boundaries for a button disabled state.

3. **Silent error handling is a feature** — The `.catch(console.error)` pattern is actually more resilient. If storage targets fail to load, the page still renders with all app details, keys, and backup history. Moving to the loader would trigger the route's `errorComponent`, nuking the entire page for a partial failure.

4. **Architectural mismatch** — Storage targets are a global resource (`GET /api/storage-targets` takes no `appId`). Coupling them to a per-app route loader means re-fetching identical global data on every app detail navigation.

5. **Creates new inconsistency** — `app-modal.tsx` uses the same `useEffect` pattern for storage targets (it's a modal, not a route). Moving to the loader for `$appId.tsx` creates a split: loader on detail page, `useEffect` in modal — two patterns for the same data.

6. **Existing tests already cover the behavior** — The test suite validates button disabled state (no targets + no default), button enabled state (default exists), and the full trigger dialog flow. The "no flash from first render" test would verify an imperceptible timing detail.

**Priority should go to issues 09-12** (critical/medium security and data integrity fixes).

## Original issue (for reference)

### What to build

On the App detail page, Storage Targets are fetched client-side via a `useEffect` + `listStorageTargets()` call, while App data, App Keys, and Backup Jobs are all fetched in the route loader using the parallel promise pattern. This creates an inconsistency:

- Storage targets load after the page renders, causing a brief flash where the Trigger Backup button may be incorrectly enabled/disabled
- The data fetching pattern is inconsistent with the rest of the page (loader vs useEffect)
- The `activeTargets` derived state depends on a client-side fetch that could fail silently (error is only logged to console)

**Fix**: move the Storage Targets fetch into the route loader alongside the existing `appPromise`, `keysPromise`, and `backupJobsPromise`. Add a `storageTargetsPromise` to the loader return value. The `AppDetailPage` component consumes it via `<Await>` like the other data.

The `activeTargets` derivation (filtering for `status === 'active'`) moves into the component's render function using the resolved data from `<Await>`, eliminating the `useState` + `useEffect` + `useMemo` chain.

The Trigger Backup button's disabled state and the `TriggerBackupDialog`'s `activeTargets` prop both derive from the resolved storage targets data, ensuring consistent availability from first render.

Update frontend tests:
- App detail page route loader returns `storageTargetsPromise`
- Trigger button renders with correct disabled state from first render (no flash)
- Trigger dialog receives active targets from loader data
- Existing App detail page tests still pass

## Acceptance criteria

- [ ] Route loader includes `storageTargetsPromise` alongside existing promises
- [ ] `AppDetailPage` consumes storage targets via `<Await>` instead of `useEffect` + `useState`
- [ ] `activeTargets` is derived from loader data, not client-side fetch state
- [ ] Trigger Backup button disabled state is correct from first render
- [ ] `TriggerBackupDialog` receives `activeTargets` from loader-resolved data
- [ ] Existing App detail page and trigger dialog tests still pass

## Blocked by

None - can start immediately

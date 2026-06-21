Status: ready-for-agent

## What to build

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

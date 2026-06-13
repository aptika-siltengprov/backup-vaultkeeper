# Debugging Failing Tests

Source: https://main.vitest.dev/guide/learn/debugging-tests

## Reading the Error

When a test fails, Vitest provides:
1. **The header:** The full path in the test tree (file > describe > test).
2. **The assertion message:** What kind of check failed and the compared values.
3. **The diff:** Lines starting with `+` are what you actually got, `-` are what you expected.
4. **The code snippet:** The exact line and a few surrounding lines with a caret `^` pointing to the failing assertion.

## Isolating the Problem

Run just that one test to isolate the issue:

```bash
vitest src/user.test.ts                     # run only the failing file
vitest -t "sets the default role"           # run by name pattern
vitest src/user.test.ts -t "sets the default role"
vitest --bail 1                             # stop after 1 failure
```

Or add `.only` in code:

```ts
test.only('sets the default role', () => { ... })
describe.only('user service', () => { ... })
```

## Common Causes

### Shared State

If a test passes alone but fails in the suite, it's usually shared state.

```ts
// ❌ Shared between tests
const users = []

// ✅ Reset per test
let users: string[]
beforeEach(() => { users = [] })
```

### Unawaited Promises

If an async assertion isn't awaited, it might run after the test finishes, causing silent failures or weird errors.

```ts
// ❌ Unawaited
expect(fetchUser(1)).resolves.toMatchObject({ name: 'Alice' })

// ✅ Awaited
await expect(fetchUser(1)).resolves.toMatchObject({ name: 'Alice' })
```

### Flaky Timers

If tests randomly fail due to timing, switch to fake timers:

```ts
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
```

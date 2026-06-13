# Recipes

## Recipe 1: Database Transaction per Test

Source: https://main.vitest.dev/guide/recipes/db-transaction

Wrap each test in a rolled-back transaction so nothing commits and there's no per-test truncation:

```ts
// test-helpers/db.ts
import { test as baseTest } from 'vitest'
import { createTestDatabase } from './db.ts'

export const test = baseTest
  .extend('db', { scope: 'file' }, async ({}, { onCleanup }) => {
    const db = await createTestDatabase()
    onCleanup(() => db.close())
    return db
  })

test.aroundEach(async (runTest, { db }) => {
  await db.transaction(runTest)  // runTest = thunk that runs the test
})
```

Usage:

```ts
import { test } from './test-helpers/db.ts'

test('insert user', async ({ db }) => {
  await db.insert({ name: 'Alice' })
  // automatically rolled back when test ends
})
```

How it works:
- `scope: 'file'` → `db` fixture created once per file (one connection)
- `onCleanup` → connection closed after all tests in file finish
- `aroundEach` → every test runs inside `db.transaction()` → rollback on resolve

> Requires your driver to support nested transactions or savepoints.

---

## Recipe 2: Cancellable Test Resources

Source: https://main.vitest.dev/guide/recipes/cancellable

Any resource that ignores test cancellation (fetch, child process, polling loop) will block the worker thread. Use `test.signal` to abort it:

```ts
import { test } from 'vitest'

test('stop request on timeout', async ({ signal }) => {
  await fetch('/heavy-resource', { signal })
}, 2000)  // abort after 2 s instead of hanging
```

Vitest fires `signal` on: timeout, `--bail` after another failure, Ctrl+C.

Works with any Web API accepting `AbortSignal`: `fetch`, `EventSource`, `addEventListener`, `ReadableStream`, `setTimeout` via `AbortController`.

---

## Recipe 3: Waiting for Async Conditions

Source: https://main.vitest.dev/guide/recipes/wait-for

### `expect.poll` — retry an assertion

```ts
const server = createServer()

await expect.poll(() => server.isReady, {
  timeout: 500,
  interval: 20,
}).toBe(true)
```

- Retries the callback + matcher at each interval
- Failure message is a standard `expect` diff
- Does NOT work with: snapshot matchers, `.resolves`/`.rejects`, `toThrow`

### `vi.waitFor` — wait for work to succeed

```ts
test('database is reachable', async () => {
  const db = await vi.waitFor(
    () => connect(DB_URL),         // throws until ready
    { timeout: 2000, interval: 100 },
  )
  expect(db.isConnected).toBe(true)
})
```

- Callback throwing = retry
- Callback resolving = done, returns the value

---

## Recipe 4: Type Narrowing in Tests (v4.0+)

Source: https://main.vitest.dev/guide/recipes/type-narrowing

`expect.assert(value)` throws at runtime AND narrows the TypeScript type. Replaces unsafe `as`, `!`, and misleading `toBeTruthy`:

```ts
test('reads stored user', () => {
  const user = cache.get('alice') // typed as { id, name } | undefined
  expect.assert(user)             // throws if undefined, narrows type
  expect(user.name).toBe('Alice') // no ! or as needed
})
```

---

## Recipe 5: Custom Assertion Helpers (v4.1+)

Source: https://main.vitest.dev/guide/recipes/custom-assertions

`vi.defineHelper` wraps a function so stack traces point at the **call site** rather than the helper internals:

```ts
import { expect, vi } from 'vitest'

const assertValidUser = vi.defineHelper((user: unknown) => {
  expect(user).toHaveProperty('id')
  expect(user).toHaveProperty('name')
  // ❌ failure does NOT point to lines here
})

test('example', () => {
  assertValidUser(response.body)  // ✅ failure points HERE
})
```

Particularly useful when the same helper is called from many tests.

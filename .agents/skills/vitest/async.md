# Async Testing

Source: https://main.vitest.dev/guide/learn/async

## Pattern 1 — async/await (preferred)

```ts
test('fetches user by id', async () => {
  const user = await fetchUser(1)
  expect(user.name).toBe('Alice')
})
```

Vitest waits for the returned Promise to resolve. Any rejection = test failure.

## Pattern 2 — `.resolves` / `.rejects`

Assert on a Promise directly without unwrapping into a variable:

```ts
test('resolves to Alice', async () => {
  await expect(fetchUser(1)).resolves.toMatchObject({ name: 'Alice' })
})

test('rejects with an error', async () => {
  await expect(fetchInvalidUser()).rejects.toThrow('User not found')
})
```

> **Always `await` the assertion.** Vitest will warn on unawaited assertions, but it's best to be explicit.

## Pattern 3 — assertion counting guard

Protects against empty loops where assertions never run:

```ts
test('callback is invoked for every item', async () => {
  expect.hasAssertions()           // fail if 0 assertions ran

  const data = await fetchData()
  data.items.forEach(item => {
    expect(item.id).toBeDefined()
  })
  // if data.items is empty → test fails instead of silently passing
})
```

## Polling — `expect.poll`

Retry an assertion on an interval until it passes or times out:

```ts
import { expect, test } from 'vitest'
import { createServer } from './server.ts'

test('server starts', async () => {
  const server = createServer()

  await expect.poll(() => server.isReady, {
    timeout: 500,  // ms
    interval: 20,  // ms
  }).toBe(true)
})
```

`expect.poll` makes every assertion asynchronous — always `await` it.

> Doesn't work with: snapshot matchers, `.resolves`/`.rejects`, `toThrow`. Use `vi.waitFor` for those.

## Polling — `vi.waitFor`

Wait for the operation itself to succeed (not just an assertion):

```ts
test('database is reachable', async () => {
  const db = await vi.waitFor(
    () => connect(DB_URL),  // throws ECONNREFUSED until ready
    { timeout: 2000, interval: 100 },
  )
  expect(db.isConnected).toBe(true)
})
```

Each thrown error queues another retry. First non-throwing call resolves the wait.

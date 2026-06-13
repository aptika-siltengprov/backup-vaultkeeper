# Setup & Teardown

Source: https://main.vitest.dev/guide/learn/setup-teardown

## Per-test hooks — `beforeEach` / `afterEach`

Run before/after **every** test in the file (or the enclosing `describe`).
Use to reset mutable state so tests don't bleed into each other.

```ts
import { afterEach, beforeEach, expect, test } from 'vitest'

let items: string[]

beforeEach(() => {
  items = ['apple', 'banana', 'cherry']  // fresh array every test
})

afterEach(() => {
  items = []
})

test('starts with 3 fruits', () => {
  expect(items).toHaveLength(3)
})

test('can remove an item', () => {
  items.pop()
  expect(items).toHaveLength(2)
  // mutation here does NOT affect the next test — beforeEach resets
})
```

## One-time hooks — `beforeAll` / `afterAll`

Run once for the entire file. Use for expensive resources (DB connections, servers):

```ts
import { afterAll, beforeAll, test } from 'vitest'

let db: Database

beforeAll(async () => {
  db = await connectToDatabase()
})

afterAll(async () => {
  await db.close()
})

test('can query users', async () => {
  const users = await db.query('SELECT * FROM users')
  expect(users.length).toBeGreaterThan(0)
})
```

## Scoping with `describe`

Hooks inside a `describe` only apply to tests in that block.
Top-level hooks apply to every test in the file.

```ts
describe('math', () => {
  let value: number

  beforeEach(() => { value = 0 })

  test('can add', () => {
    value += 5
    expect(value).toBe(5)
  })

  test('can subtract', () => {
    value -= 3
    expect(value).toBe(-3)  // reset to 0 by beforeEach
  })
})
```

## Global mock cleanup (config)

Avoid writing `afterEach(() => vi.restoreAllMocks())` everywhere by setting it in config:

```ts
// vitest.config.ts
export default defineConfig({
  test: {
    restoreMocks: true,  // equivalent to vi.restoreAllMocks() after each test
    clearMocks: true,    // equivalent to vi.clearAllMocks()
    resetMocks: true,    // equivalent to vi.resetAllMocks()
  },
})
```

## Execution order

For a file with nested describes:

1. `beforeAll` (file)
2. Per test: `beforeAll` (describe) → `beforeEach` (file) → `beforeEach` (describe) → test → `afterEach` (describe) → `afterEach` (file)
3. `afterAll` (describe)
4. `afterAll` (file)

# Mocking

Sources:
- https://main.vitest.dev/guide/learn/mock-functions
- https://main.vitest.dev/guide/mocking

## Which tool to use

| Tool | Best for | Notes |
|---|---|---|
| `vi.fn()` | Standalone mock / callback | Returns `undefined`; tracks calls |
| `vi.spyOn(obj, 'method')` | Observe/override existing method | Preserves original; easy to restore |
| `vi.mock('module')` | Replace entire module | Hoisted; use for external deps only |

> **Prefer `vi.spyOn` over `vi.mock`** — less magic, more type-safe, easier to restore.

---

## `vi.fn()` — basic mock

```ts
import { expect, test, vi } from 'vitest'

test('mock basics', () => {
  const getApples = vi.fn()
  getApples()

  expect(getApples).toHaveBeenCalled()
  expect(getApples).toHaveBeenCalledTimes(1)
  expect(getApples()).toBeUndefined()   // default return
})
```

### Return values

```ts
const getApples = vi.fn()

getApples.mockReturnValue(10)      // always
getApples.mockReturnValueOnce(20)  // once, then falls back

expect(getApples()).toBe(20)       // once
expect(getApples()).toBe(10)       // falls back to default
```

### Async mocks

```ts
fetchUser.mockResolvedValue({ name: 'Alice' })
fetchUser.mockRejectedValue(new Error('Not found'))
```

### Custom implementation

```ts
const add = vi.fn((a: number, b: number) => a + b)
// or
add.mockImplementation((a, b) => a + b)
add.mockImplementationOnce((a, b) => a - b)  // one-time override
```

### Inspecting calls

```ts
greet('Alice')
greet('Bob')

expect(greet).toHaveBeenCalledWith('Alice')
expect(greet.mock.calls).toEqual([['Alice'], ['Bob']])
expect(greet.mock.results[0].value).toBe('Hello, Alice!')
```

### Clearing / resetting

```ts
vi.clearAllMocks()   // resets call history (not implementation)
vi.resetAllMocks()   // resets call history + implementation
vi.restoreAllMocks() // restores spies to original; call in afterEach
```

---

## `vi.spyOn()` — spy on existing method

```ts
import * as userService from './user-service.js'

const spy = vi.spyOn(userService, 'getUser').mockReturnValue({ name: 'Alice' })

// ... run code that calls userService.getUser ...

expect(spy).toHaveBeenCalledWith(1)

spy.mockRestore() // restore original implementation
```

---

## `vi.mock()` — replace an entire module

`vi.mock` calls are **hoisted** above imports — they run before anything else.

```ts
import { getUserById } from './user-service.js'
import { vi } from 'vitest'

vi.mock('./user-service.js')   // auto-mocks all exports as vi.fn()

test('uses mocked service', async () => {
  getUserById.mockResolvedValue({ id: 1, name: 'Alice' })
  // ...
})
```

### Partial mocks with `importActual`

```ts
vi.mock('./utils.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./utils.js')>()
  return {
    ...actual,
    formatDate: vi.fn(),  // only override this one
  }
})
```

---

## Mocking modules (dates, timers, globals)

### Fake timers

```ts
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

test('fires after delay', () => {
  const fn = vi.fn()
  setTimeout(fn, 100)
  vi.advanceTimersByTime(100)
  expect(fn).toHaveBeenCalledOnce()
})
```

### Mock current date

```ts
vi.setSystemTime(new Date('2024-01-01'))
expect(new Date().getFullYear()).toBe(2024)
```

### Mock `fetch` / requests

Use [msw](https://mswjs.io/) for request interception — it works in both Node and browser.

```ts
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'

const server = setupServer(
  http.get('/api/user/:id', () => HttpResponse.json({ name: 'Alice' }))
)

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
```

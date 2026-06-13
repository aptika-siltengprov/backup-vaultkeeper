---
name: vitest
description: Vitest testing framework best practices, patterns, and recipes for TypeScript/Node projects using Vite. Covers writing tests, matchers, async testing, mocking, snapshots, lifecycle hooks, and performance. Use when writing or reviewing tests, adding test coverage, setting up Vitest, or asking about testing patterns in a Vite/TypeScript project.
---

# Vitest

Vitest is a Vite-native testing framework with Jest-compatible API, first-class TypeScript support, and no extra compiler setup.

## Quick start

```ts
// math.test.ts
import { describe, expect, it } from 'vitest'
import { add } from './math.js'

describe('add', () => {
  it('returns the sum', () => {
    expect(add(1, 2)).toBe(3)
  })
})
```

```bash
npx vitest            # watch mode
npx vitest run        # single run (CI)
npx vitest run --coverage
```

## Config baseline

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: false,         // explicit imports preferred
    environment: 'node',    // or 'jsdom'
    isolate: true,          // set false to speed up stateless suites
    fileParallelism: true,
    coverage: { provider: 'v8', reporter: ['text', 'lcov'] },
  },
})
```

## Key workflows

- [Writing & organising tests](./writing_tests.md)
- [Matchers reference](./matchers.md)
- [Async testing](./async.md)
- [Setup & teardown hooks](./lifecycle.md)
- [Mocking — vi.fn, vi.spyOn, vi.mock](./mocking.md)
- [Snapshot testing](./snapshots.md)
- [Debugging tests](./debugging.md)
- [Writing tests with AI](./ai_testing.md)
- [Recipes (DB, async conditions, type narrowing)](./recipes.md)
- [Performance tuning](./performance.md)

## Golden rules

1. **Test behaviour, not implementation.** Assert outputs, not internal state.
2. **One behaviour per test.** Split if the name has "and".
3. **Arrange-Act-Assert.** Three sections; no comments needed once habitual.
4. **Prefer `vi.spyOn` over `vi.mock`.** Easier to restore, more type-safe.
5. **Always clean up.** Call `vi.restoreAllMocks()` or use `restoreMocks: true` in config.
6. **Await async assertions.** `await expect(promise).resolves.toBe(...)`.
7. **Guard empty loops.** Use `expect.hasAssertions()` when asserting inside callbacks.
8. **Commit snapshots.** Treat `.snap` files like any other assertion.

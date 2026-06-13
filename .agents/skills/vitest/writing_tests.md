# Writing Tests

Source: https://main.vitest.dev/guide/learn/writing-tests

## File conventions

- Name files `*.test.ts` or `*.spec.ts` — Vitest finds them automatically.
- Co-locate with source **or** use a `__tests__/` directory — either works.
- TypeScript works out of the box; no ts-jest, no extra config.

```
src/
  utils.ts
  utils.test.ts          # co-located ✓
  __tests__/
    utils.test.ts        # dedicated dir also fine ✓
```

## Anatomy of a test

```ts
import { describe, expect, it } from 'vitest'

describe('formatPrice', () => {
  it('formats USD with two decimal places', () => {
    expect(formatPrice(10, 'USD')).toBe('$10.00')
  })

  it('handles zero', () => {
    expect(formatPrice(0, 'USD')).toBe('$0.00')
  })
})
```

- `test` / `it` — identical; use whichever reads better.
- Keep nesting **shallow**. Two levels max.

## What to test

Focus on the **contract**: inputs → outputs, errors, side effects.

```ts
// ✅ Test outputs (behaviour)
expect(formatPrice(10, 'EUR')).toBe('€10.00')

// ❌ Don't test internals
expect(Intl.NumberFormat).toHaveBeenCalledWith('en-US', { style: 'currency', currency: 'EUR' })
```

> Rule: if someone refactors the internals but the output stays the same, should the test break? If yes → testing implementation details.

## Arrange-Act-Assert

```ts
it('removes an item from the list', () => {
  // Arrange
  const list = new ShoppingList()
  list.add('milk')
  list.add('bread')

  // Act
  list.remove('milk')

  // Assert
  expect(list.getItems()).toEqual(['bread'])
})
```

## Edge cases

Cover boundaries, error paths, and realistic bad inputs:

```ts
test('throws for negative ages', () => {
  expect(() => parseAge('-1')).toThrow('Invalid age: -1')
})

test('throws for values above 150', () => {
  expect(() => parseAge('151')).toThrow('Invalid age: 151')
})
```

## Naming

- **Good:** `'formats USD prices'`
- **Bad:** `'calls Intl.NumberFormat with correct options'`
- If the name contains "and" → split into two tests.

## Property-based testing

For wide input ranges, use [fast-check](https://fast-check.dev/) (integrates with Vitest):

```ts
import fc from 'fast-check'

test('parseAge is idempotent for valid ages', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 150 }), (n) => {
    expect(parseAge(String(n))).toBe(n)
  }))
})
```

# Snapshot Testing

Source: https://main.vitest.dev/guide/learn/snapshots

## When to use

Complex structured output (large objects, rendered HTML, multi-line formatted strings) where writing individual field assertions would be tedious and fragile.

## File snapshots — `toMatchSnapshot()`

```ts
import { expect, test } from 'vitest'

test('generates a greeting', () => {
  expect(generateGreeting('Alice')).toMatchSnapshot()
})
```

First run creates `__snapshots__/example.test.ts.snap`:

```
exports['generates a greeting 1'] = `
{
  "message": "Hello, Alice!",
  "timestamp": null,
  "version": 2,
}
`
```

Subsequent runs compare against it character-by-character.

> **Commit snapshot files to version control.** Review them in PRs like any assertion.

## Inline snapshots — `toMatchInlineSnapshot()`

Keep the expected value right in the test file:

```ts
test('generates a greeting', () => {
  // Write without argument first:
  expect(generateGreeting('Alice')).toMatchInlineSnapshot()
  // Vitest auto-fills the string on first run ↓
})
```

After first run:

```ts
test('generates a greeting', () => {
  expect(generateGreeting('Alice')).toMatchInlineSnapshot(`
    {
      "message": "Hello, Alice!",
      "timestamp": null,
      "version": 2,
    }
  `)
})
```

## Updating snapshots

```bash
vitest run -u          # update all snapshots
vitest run --reporter=verbose -u
```

Or press `u` in interactive watch mode.

## When snapshots break

A failing snapshot means the output changed. Ask: is this intentional?
- If yes → update the snapshot.
- If no → you found a regression.

## Tips

- Avoid snapshotting things that change every run (timestamps, random IDs) — use `expect.any(Number)` inside `toMatchObject` instead.
- Prefer **inline snapshots** for small values; file snapshots for large renders.
- Use `toMatchFileSnapshot('path/to/file')` to snapshot to a custom file path.

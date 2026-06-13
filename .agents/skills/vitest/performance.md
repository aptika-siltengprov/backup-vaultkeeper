# Performance

Source: https://main.vitest.dev/guide/improving-performance

## Test isolation

By default Vitest runs each test **file** in isolation (separate Worker/process).
This is safe but slow. If your code doesn't rely on side effects between files, disable it:

```bash
vitest --no-isolate
```

```ts
// vitest.config.ts
export default defineConfig({
  test: { isolate: false }
})
```

Mix isolated and non-isolated via `projects`:

```ts
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'isolated', isolate: true, exclude: ['**.ni.test.ts'] } },
      { test: { name: 'fast',     isolate: false, include: ['**.ni.test.ts'] } },
    ],
  },
})
```

> `vmThreads` pool cannot disable isolation — switch to `threads` instead.

## File parallelism

Disable if startup overhead dominates (e.g., heavy module loading):

```bash
vitest --no-file-parallelism
```

```ts
test: { fileParallelism: false }
```

## Limit directory search

Narrow where Vitest looks for test files to avoid scanning unrelated directories:

```ts
test: { dir: './src' }
```

## FS module cache (experimental)

Persist Vite's transform cache to disk so watch-mode reruns skip retransforming:

```ts
test: {
  experimental: {
    fsModuleCache: true,
  },
}
```

Most beneficial when rerunning a small subset of tests that depend on large modules.

## Pool selection

| Pool | Isolation | Speed | Notes |
|---|---|---|---|
| `threads` (default) | Per-file Worker | Fast | Can share Worker between files with `isolate: false` |
| `forks` | Per-file child process | Slower start | Better for native modules / memory safety |
| `vmThreads` | Per-file VM context | Fastest with isolation | Cannot disable isolation |
| `vmForks` | Per-file VM + fork | Similar to vmThreads | |

```ts
test: { pool: 'threads' }
```

## Coverage

```bash
vitest run --coverage
```

```ts
test: {
  coverage: {
    provider: 'v8',           // or 'istanbul'
    reporter: ['text', 'lcov'],
    exclude: ['**/*.test.ts', 'vitest.config.ts'],
    thresholds: { lines: 80, functions: 80, branches: 70 },
  },
}
```

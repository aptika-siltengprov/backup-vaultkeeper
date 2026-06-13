# Matchers

Source: https://main.vitest.dev/guide/learn/matchers

Full API: https://main.vitest.dev/api/expect

## Equality

| Matcher | Use |
|---|---|
| `toBe(val)` | Primitive exact equality (`Object.is`) |
| `toEqual(obj)` | Deep recursive equality (ignores `undefined` props) |
| `toStrictEqual(obj)` | Like `toEqual` but also checks type, `undefined` props, sparse arrays |

```ts
// Primitives → toBe
expect(2 + 2).toBe(4)

// Objects → toEqual
expect(data).toEqual({ one: 1, two: 2 })

// Strict type check → toStrictEqual
expect(new User('Alice')).not.toStrictEqual({ name: 'Alice' })
```

> Rule: `toBe` for primitives, `toEqual` for structure, `toStrictEqual` when types matter.

## Negation

Insert `.not` before any matcher:

```ts
expect(1 + 2).not.toBe(0)
```

## Truthiness

| Matcher | Passes for |
|---|---|
| `toBeNull()` | exactly `null` |
| `toBeUndefined()` | exactly `undefined` |
| `toBeDefined()` | anything that isn't `undefined` |
| `toBeTruthy()` | truthy (non-zero, non-empty, non-null) |
| `toBeFalsy()` | falsy (0, '', null, undefined, false) |

> Use the most specific matcher available — `toBeTruthy` hides bugs when `0` or `""` would be wrong.

## Numbers

```ts
expect(0.1 + 0.2).toBeCloseTo(0.3, 5) // floating point
expect(value).toBeGreaterThan(3)
expect(value).toBeGreaterThanOrEqual(3)
expect(value).toBeLessThan(5)
expect(value).toBeLessThanOrEqual(5)
expect(value).toBeNaN()
```

## Strings

```ts
expect('hello world').toContain('world')
expect('hello world').toMatch(/world/)
expect('hello world').toMatch('world')
```

## Arrays / iterables

```ts
expect([1, 2, 3]).toContain(2)
expect([{ a: 1 }]).toContainEqual({ a: 1 })
expect(arr).toHaveLength(3)
```

## Objects

```ts
expect(obj).toHaveProperty('name')
expect(obj).toHaveProperty('address.city', 'Sydney')
expect(obj).toMatchObject({ name: 'Alice' }) // partial match
```

## Errors

```ts
expect(() => risky()).toThrow()
expect(() => risky()).toThrow('message substring')
expect(() => risky()).toThrow(TypeError)
expect(() => risky()).toThrowError(/regex/)
```

## Mocks

```ts
expect(mockFn).toHaveBeenCalled()
expect(mockFn).toHaveBeenCalledTimes(2)
expect(mockFn).toHaveBeenCalledWith('arg1', 42)
expect(mockFn).toHaveBeenLastCalledWith('last-arg')
expect(mockFn).toHaveReturnedWith(value)
```

## Async wrappers

```ts
await expect(promise).resolves.toBe('value')
await expect(promise).rejects.toThrow('error')
```

## Assertion counting (async guard)

```ts
test('each item is defined', async () => {
  expect.hasAssertions()           // fail if 0 assertions ran
  const items = await fetchItems()
  items.forEach(item => expect(item.id).toBeDefined())
})
```

## Type narrowing

```ts
// expect.assert narrows TypeScript type at runtime (v4.0+)
const user = cache.get('alice') // typed as T | undefined
expect.assert(user)             // throws if undefined, narrows below
expect(user.name).toBe('Alice') // no ! needed
```

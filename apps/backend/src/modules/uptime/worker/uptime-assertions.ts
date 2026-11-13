// Single cohesive assertion evaluation engine (exception <= 300 LOC per splitting-rubric.md)
import type { Assertion } from '../schemas/index.js'

export interface AssertionContext {
  statusCode: number
  headers: Record<string, string | string[] | undefined>
  body: string
}

export interface AssertionResult {
  type: Assertion['type']
  target?: string
  passed: boolean
  expected?: unknown
  actual?: unknown
  message?: string
}

export function evaluateStatusCodeRule(statusCode: number, rule: string): boolean {
  const parts = rule.split(',').map((p) => p.trim())
  for (const part of parts) {
    if (!part) continue
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim())
      const start = parseInt(startStr, 10)
      const end = parseInt(endStr, 10)
      if (!Number.isNaN(start) && !Number.isNaN(end) && statusCode >= start && statusCode <= end) {
        return true
      }
    } else {
      const expectedCode = parseInt(part, 10)
      if (!Number.isNaN(expectedCode) && statusCode === expectedCode) {
        return true
      }
    }
  }
  return false
}

function resolveJsonPath(obj: unknown, path: string): unknown {
  let cleanPath = path.trim()
  if (cleanPath.startsWith('$')) {
    cleanPath = cleanPath.slice(1)
  }
  if (cleanPath.startsWith('.')) {
    cleanPath = cleanPath.slice(1)
  }
  if (!cleanPath) return obj

  // Parse path tokens e.g. "a.b[0].c" -> ["a", "b", "0", "c"]
  const tokens: (string | number)[] = []
  const regex = /([^[.\]]+)|\[(\d+)\]/g
  let match: RegExpExecArray | null

  while ((match = regex.exec(cleanPath)) !== null) {
    if (match[1] !== undefined) {
      tokens.push(match[1])
    } else if (match[2] !== undefined) {
      tokens.push(parseInt(match[2], 10))
    }
  }

  let current: unknown = obj
  for (const token of tokens) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined
    }
    current = (current as Record<string | number, unknown>)[token]
  }

  return current
}

function isPrimitive(val: unknown): val is string | number | boolean | bigint {
  return (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean' ||
    typeof val === 'bigint'
  )
}

function areValuesEqual(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true
  if (actual === undefined || expected === undefined) return false
  if (actual === null || expected === null) return false
  if (typeof actual === 'object' && typeof expected === 'object') {
    return JSON.stringify(actual) === JSON.stringify(expected)
  }
  if (isPrimitive(actual) && isPrimitive(expected)) {
    return String(actual) === String(expected)
  }
  return false
}
function parseNumeric(val: unknown): number | null {
  if (typeof val === 'number' && !Number.isNaN(val)) return val
  if (typeof val === 'string' && val.trim() !== '') {
    const num = Number(val)
    if (!Number.isNaN(num)) return num
  }
  return null
}

export function evaluateAssertions(
  assertions: Assertion[],
  context: AssertionContext,
): AssertionResult[] {
  const results: AssertionResult[] = []

  let parsedJsonBody: unknown = undefined
  let parsedJsonAttempted = false

  for (const assertion of assertions) {
    switch (assertion.type) {
      case 'status_code': {
        const passed = evaluateStatusCodeRule(context.statusCode, assertion.value)
        results.push({
          type: 'status_code',
          target: 'status_code',
          passed,
          expected: assertion.value,
          actual: context.statusCode,
          message: passed
            ? undefined
            : `Expected status code matching "${assertion.value}", received ${context.statusCode}`,
        })
        break
      }

      case 'keyword_present': {
        const passed = context.body.includes(assertion.value)
        results.push({
          type: 'keyword_present',
          target: 'body',
          passed,
          expected: assertion.value,
          message: passed
            ? undefined
            : `Expected keyword "${assertion.value}" not found in response body`,
        })
        break
      }

      case 'keyword_absent': {
        const passed = !context.body.includes(assertion.value)
        results.push({
          type: 'keyword_absent',
          target: 'body',
          passed,
          expected: assertion.value,
          message: passed
            ? undefined
            : `Disallowed keyword "${assertion.value}" was present in response body`,
        })
        break
      }

      case 'regex': {
        let passed = false
        let errorMessage: string | undefined
        try {
          const reg = new RegExp(assertion.value)
          // Bound regex execution to max 512KB of response body to avoid catastrophic backtracking / ReDoS
          const maxBodyBytes = 512 * 1024
          const targetBody =
            context.body.length > maxBodyBytes ? context.body.slice(0, maxBodyBytes) : context.body

          passed = reg.test(targetBody)
          if (!passed) {
            errorMessage = `Response body does not match regex pattern /${assertion.value}/`
          }
        } catch (err) {
          errorMessage = `Invalid regex pattern: ${err instanceof Error ? err.message : String(err)}`
        }

        results.push({
          type: 'regex',
          target: 'body',
          passed,
          expected: assertion.value,
          message: errorMessage,
        })
        break
      }

      case 'header': {
        const normalizedKey = assertion.key.toLowerCase()
        const foundHeaderKey = Object.keys(context.headers).find(
          (k) => k.toLowerCase() === normalizedKey,
        )
        const rawActualValue = foundHeaderKey ? context.headers[foundHeaderKey] : undefined
        const actualValue = Array.isArray(rawActualValue)
          ? rawActualValue.join(', ')
          : rawActualValue !== undefined
            ? String(rawActualValue)
            : undefined

        const op = assertion.operator || 'equals'
        let passed = false

        if (actualValue !== undefined) {
          if (op === 'equals') {
            passed = actualValue.toLowerCase() === assertion.value.toLowerCase()
          } else if (op === 'contains') {
            passed = actualValue.toLowerCase().includes(assertion.value.toLowerCase())
          }
        }

        results.push({
          type: 'header',
          target: assertion.key,
          passed,
          expected: assertion.value,
          actual: actualValue,
          message: passed
            ? undefined
            : `Header "${assertion.key}" ${op === 'contains' ? 'does not contain' : 'does not equal'} "${assertion.value}" (actual: ${actualValue === undefined ? 'missing' : `"${actualValue}"`})`,
        })
        break
      }

      case 'jsonpath': {
        if (!parsedJsonAttempted) {
          try {
            parsedJsonBody = JSON.parse(context.body)
          } catch {
            parsedJsonBody = undefined
          }
          parsedJsonAttempted = true
        }

        if (parsedJsonBody === undefined) {
          results.push({
            type: 'jsonpath',
            target: assertion.path,
            passed: false,
            expected: assertion.value,
            message: 'Failed to parse response body as JSON',
          })
          break
        }

        const actualVal = resolveJsonPath(parsedJsonBody, assertion.path)
        let passed = false

        switch (assertion.operator) {
          case 'exists':
            passed = actualVal !== undefined
            break
          case 'eq':
            passed = actualVal !== undefined && areValuesEqual(actualVal, assertion.value)
            break
          case 'neq':
            passed = actualVal !== undefined && !areValuesEqual(actualVal, assertion.value)
            break
          case 'contains':
            if (actualVal === undefined || actualVal === null) {
              passed = false
            } else if (Array.isArray(actualVal)) {
              passed = actualVal.some((item) => areValuesEqual(item, assertion.value))
            } else if (typeof actualVal === 'string') {
              passed = actualVal.includes(String(assertion.value))
            }
            break
          case 'gt': {
            const actualNum = parseNumeric(actualVal)
            const expectedNum = parseNumeric(assertion.value)
            passed = actualNum !== null && expectedNum !== null && actualNum > expectedNum
            break
          }
          case 'lt': {
            const actualNum = parseNumeric(actualVal)
            const expectedNum = parseNumeric(assertion.value)
            passed = actualNum !== null && expectedNum !== null && actualNum < expectedNum
            break
          }
        }

        const failureMessage =
          actualVal === undefined && assertion.operator !== 'exists'
            ? `JSONPath "${assertion.path}" not found in response body`
            : `JSONPath "${assertion.path}" condition failed: ${assertion.operator} ${JSON.stringify(assertion.value)} (actual: ${JSON.stringify(actualVal)})`

        results.push({
          type: 'jsonpath',
          target: assertion.path,
          passed,
          expected: assertion.value,
          actual: actualVal,
          message: passed ? undefined : failureMessage,
        })
        break
      }
    }
  }

  return results
}

import { describe, it, expect } from 'vitest'
import {
  evaluateAssertions,
  evaluateStatusCodeRule,
  type AssertionContext,
} from './uptime-assertions.js'
import type { Assertion } from '../types/uptime-schemas.js'

describe('uptime-assertions', () => {
  describe('evaluateStatusCodeRule', () => {
    it('matches exact code', () => {
      expect(evaluateStatusCodeRule(200, '200')).toBe(true)
      expect(evaluateStatusCodeRule(404, '200')).toBe(false)
    })

    it('matches comma-separated list', () => {
      expect(evaluateStatusCodeRule(200, '200, 204, 301')).toBe(true)
      expect(evaluateStatusCodeRule(204, '200, 204, 301')).toBe(true)
      expect(evaluateStatusCodeRule(400, '200, 204, 301')).toBe(false)
    })

    it('matches range', () => {
      expect(evaluateStatusCodeRule(200, '200-299')).toBe(true)
      expect(evaluateStatusCodeRule(204, '200-299')).toBe(true)
      expect(evaluateStatusCodeRule(299, '200-299')).toBe(true)
      expect(evaluateStatusCodeRule(300, '200-299')).toBe(false)
      expect(evaluateStatusCodeRule(199, '200-299')).toBe(false)
    })

    it('matches combinations of ranges and single codes', () => {
      expect(evaluateStatusCodeRule(401, '200-299, 401, 500-503')).toBe(true)
      expect(evaluateStatusCodeRule(502, '200-299, 401, 500-503')).toBe(true)
      expect(evaluateStatusCodeRule(404, '200-299, 401, 500-503')).toBe(false)
    })
  })

  describe('evaluateAssertions', () => {
    const defaultContext: AssertionContext = {
      statusCode: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'x-server-id': 'app-node-01',
      },
      body: JSON.stringify({
        status: 'ok',
        version: '1.2.0',
        count: 42,
        active: true,
        tags: ['api', 'v1'],
        nested: {
          deep: {
            val: 'found',
          },
        },
      }),
    }

    it('evaluates status_code assertion', () => {
      const assertions: Assertion[] = [
        { type: 'status_code', value: '200-299' },
        { type: 'status_code', value: '400' },
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results).toHaveLength(2)
      expect(results[0]).toMatchObject({
        type: 'status_code',
        target: 'status_code',
        passed: true,
        expected: '200-299',
        actual: 200,
      })
      expect(results[1]).toMatchObject({
        type: 'status_code',
        target: 'status_code',
        passed: false,
        expected: '400',
        actual: 200,
      })
    })

    it('evaluates keyword_present and keyword_absent assertions', () => {
      const assertions: Assertion[] = [
        { type: 'keyword_present', value: 'app-node' },
        { type: 'keyword_present', value: 'nonexistent' },
        { type: 'keyword_absent', value: 'database connection error' },
        { type: 'keyword_absent', value: '1.2.0' },
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results[0]?.passed).toBe(false) // 'app-node' is in header, not body
      expect(results[1]?.passed).toBe(false)
      expect(results[2]?.passed).toBe(true)
      expect(results[3]?.passed).toBe(false)
    })

    it('evaluates regex assertions safely with bounded execution', () => {
      const assertions: Assertion[] = [
        { type: 'regex', value: '"version":\\s*"\\d+\\.\\d+\\.\\d+"' },
        { type: 'regex', value: '^error' },
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results[0]?.passed).toBe(true)
      expect(results[1]?.passed).toBe(false)

      // Test large body bounded execution
      const largeBody = 'a'.repeat(1024 * 1024) + 'END_MARKER'
      const largeContext: AssertionContext = {
        statusCode: 200,
        headers: {},
        body: largeBody,
      }
      const largeResult = evaluateAssertions([{ type: 'regex', value: 'END_MARKER' }], largeContext)
      // Because END_MARKER is beyond 512KB bound, it safely fails without hanging
      expect(largeResult[0]?.passed).toBe(false)
    })

    it('evaluates header assertions case-insensitively', () => {
      const assertions: Assertion[] = [
        { type: 'header', key: 'Content-Type', value: 'application/json', operator: 'contains' },
        { type: 'header', key: 'x-server-id', value: 'app-node-01', operator: 'equals' },
        { type: 'header', key: 'x-missing', value: 'any', operator: 'equals' },
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results[0]?.passed).toBe(true)
      expect(results[1]?.passed).toBe(true)
      expect(results[2]?.passed).toBe(false)
    })

    it('evaluates jsonpath assertions with eq, neq, contains, gt, lt, exists', () => {
      const assertions: Assertion[] = [
        { type: 'jsonpath', path: '$.status', operator: 'eq', value: 'ok' },
        { type: 'jsonpath', path: '$.status', operator: 'neq', value: 'down' },
        { type: 'jsonpath', path: '$.count', operator: 'gt', value: 40 },
        { type: 'jsonpath', path: '$.count', operator: 'lt', value: 50 },
        { type: 'jsonpath', path: '$.tags', operator: 'contains', value: 'api' },
        { type: 'jsonpath', path: '$.nested.deep.val', operator: 'exists' },
        { type: 'jsonpath', path: '$.missing.key', operator: 'exists' },
        { type: 'jsonpath', path: 'count', operator: 'eq', value: 42 }, // supports paths without $. prefix
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results.map((r) => r.passed)).toEqual([
        true,
        true,
        true,
        true,
        true,
        true,
        false,
        true,
      ])
    })

    it('evaluates jsonpath gt and lt assertions with numeric string coercion', () => {
      const assertions: Assertion[] = [
        { type: 'jsonpath', path: '$.count', operator: 'gt', value: '40' },
        { type: 'jsonpath', path: '$.count', operator: 'gt', value: '45' },
        { type: 'jsonpath', path: '$.count', operator: 'lt', value: '50' },
        { type: 'jsonpath', path: '$.count', operator: 'lt', value: '40' },
        { type: 'jsonpath', path: '$.status', operator: 'gt', value: '10' }, // non-numeric target
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results.map((r) => r.passed)).toEqual([true, false, true, false, false])
    })
    it('fails jsonpath eq and neq when path does not exist in response', () => {
      const assertions: Assertion[] = [
        { type: 'jsonpath', path: '$.missing.key', operator: 'eq', value: 'anything' },
        { type: 'jsonpath', path: '$.missing.key', operator: 'neq', value: 'anything' },
      ]
      const results = evaluateAssertions(assertions, defaultContext)

      expect(results[0]?.passed).toBe(false)
      expect(results[0]?.message).toContain('not found in response body')
      expect(results[1]?.passed).toBe(false)
      expect(results[1]?.message).toContain('not found in response body')
    })

    it('handles non-JSON response gracefully for jsonpath', () => {
      const htmlContext: AssertionContext = {
        statusCode: 200,
        headers: { 'content-type': 'text/html' },
        body: '<html><body>Hello World</body></html>',
      }
      const assertions: Assertion[] = [
        { type: 'jsonpath', path: '$.status', operator: 'eq', value: 'ok' },
      ]
      const results = evaluateAssertions(assertions, htmlContext)

      expect(results[0]?.passed).toBe(false)
      expect(results[0]?.message).toContain('Failed to parse response body as JSON')
    })
  })
})

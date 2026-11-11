import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { parseOrThrow, parseId } from './validation.js'
import { AppError } from './app-error.js'

describe('validation utils', () => {
  describe('parseOrThrow', () => {
    const testSchema = z.object({
      name: z.string().min(2, 'Name too short'),
      count: z.number().int().positive('Must be positive'),
    })

    it('returns validated data on success', () => {
      const data = parseOrThrow(testSchema, { name: 'Alice', count: 5 })
      expect(data).toEqual({ name: 'Alice', count: 5 })
    })

    it('throws AppError with fieldErrors on failure', () => {
      expect.assertions(4)
      try {
        parseOrThrow(testSchema, { name: 'A', count: -1 })
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        const appErr = err as AppError
        expect(appErr.statusCode).toBe(400)
        expect(appErr.fieldErrors?.name).toContain('Name too short')
        expect(appErr.fieldErrors?.count).toContain('Must be positive')
      }
    })
  })

  describe('parseId', () => {
    it('parses valid positive integer numbers and numeric strings', () => {
      expect(parseId(1)).toBe(1)
      expect(parseId(42)).toBe(42)
      expect(parseId('100')).toBe(100)
    })

    it('throws 400 for undefined, null, or empty string', () => {
      expect(() => parseId(undefined)).toThrowError('id is required')
      expect(() => parseId(null)).toThrowError('id is required')
      expect(() => parseId('')).toThrowError('id is required')
      expect(() => parseId('   ')).toThrowError('id is required')
    })

    it('throws 400 for non-numeric, float, or negative inputs', () => {
      expect(() => parseId('abc', 'app ID')).toThrowError('app ID must be a positive integer')
      expect(() => parseId('1.5', 'app ID')).toThrowError('app ID must be a positive integer')
      expect(() => parseId(-5, 'app ID')).toThrowError('app ID must be a positive integer')
      expect(() => parseId(0, 'app ID')).toThrowError('app ID must be a positive integer')
      expect(() => parseId({}, 'app ID')).toThrowError('app ID must be a positive integer')
    })
  })
})

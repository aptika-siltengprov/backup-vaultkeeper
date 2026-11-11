import { describe, expect, it } from 'vitest'
import { createAppKeySchema } from './app-keys-schemas.js'

describe('createAppKeySchema', () => {
  it('passes for a valid label', () => {
    const result = createAppKeySchema.safeParse({ label: 'My Valid Label' })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.label).toBe('My Valid Label')
    }
  })

  it('trims whitespace from the label', () => {
    const result = createAppKeySchema.safeParse({ label: '  My Valid Label   ' })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.label).toBe('My Valid Label')
    }
  })

  it('fails if label is missing', () => {
    const result = createAppKeySchema.safeParse({})
    expect(result.success).toBe(false)
  })

  it('fails if label is empty', () => {
    const result = createAppKeySchema.safeParse({ label: '' })
    expect(result.success).toBe(false)
  })

  it('fails if label contains only whitespace', () => {
    const result = createAppKeySchema.safeParse({ label: '   ' })
    expect(result.success).toBe(false)
  })

  it('fails if label exceeds 50 characters', () => {
    const longLabel = 'a'.repeat(51)
    const result = createAppKeySchema.safeParse({ label: longLabel })
    expect(result.success).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { hashKey, constantTimeEqual } from './crypto.js'

describe('constantTimeEqual', () => {
  const hashA = hashKey('token_a')
  const hashB = hashKey('token_b')

  it('returns true for equal strings', () => {
    expect(constantTimeEqual(hashA, hashA)).toBe(true)
  })

  it('returns false for different strings of same length', () => {
    expect(constantTimeEqual(hashA, hashB)).toBe(false)
  })

  it('returns false for strings of different lengths', () => {
    expect(constantTimeEqual(hashA, 'abc')).toBe(false)
  })

  it('handles empty strings', () => {
    expect(constantTimeEqual('', '')).toBe(true)
    expect(constantTimeEqual('', 'ff')).toBe(false)
  })

  it('returns false when lengths differ by hex encoding vs raw', () => {
    const short = 'a'
    const normal = hashKey('test')
    expect(constantTimeEqual(short, normal)).toBe(false)
  })
})

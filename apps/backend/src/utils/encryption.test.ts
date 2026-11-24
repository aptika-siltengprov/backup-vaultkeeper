import crypto from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { generateTriggerToken } from './crypto.js'
import { decrypt, encrypt, isEncrypted } from './encryption.js'

describe('Encryption Utilities', () => {
  describe('generateTriggerToken', () => {
    it('generates a token with "tr_" prefix followed by 32 hex characters', () => {
      const token = generateTriggerToken()
      expect(token).toMatch(/^tr_[0-9a-f]{32}$/)
      expect(token).toHaveLength(35) // 'tr_' (3) + 32 hex characters
    })
  })

  describe('encrypt / decrypt', () => {
    const secret = 'my-super-secret-key-123456789012'
    const secret2 = 'different-secret-key-9876543210'
    const plaintext = 'this-is-a-plain-trigger-token-value'

    it('successfully encrypts and decrypts a value', () => {
      const encrypted = encrypt(plaintext, secret)
      expect(encrypted).toBeTypeOf('string')
      expect(encrypted.split(':')).toHaveLength(3) // iv:tag:ciphertext

      const decrypted = decrypt(encrypted, secret)
      expect(decrypted).toBe(plaintext)
    })

    it('fails to decrypt if the wrong secret key is provided', () => {
      const encrypted = encrypt(plaintext, secret)
      expect(() => decrypt(encrypted, secret2)).toThrow()
    })

    it('fails to decrypt if the ciphertext is corrupted', () => {
      const encrypted = encrypt(plaintext, secret)
      const parts = encrypted.split(':')
      // Corrupt the ciphertext part slightly
      parts[2] = parts[2].substring(0, parts[2].length - 2) + '00'
      const corrupted = parts.join(':')

      expect(() => decrypt(corrupted, secret)).toThrow()
    })

    it('memoizes scryptSync key derivation per secret across encrypt and decrypt calls', () => {
      const scryptSpy = vi.spyOn(crypto, 'scryptSync')
      const uniqueSecret = `memoized-secret-${Date.now()}-${Math.random()}`

      const encrypted1 = encrypt(plaintext, uniqueSecret)
      const encrypted2 = encrypt('second-value', uniqueSecret)
      expect(decrypt(encrypted1, uniqueSecret)).toBe(plaintext)
      expect(decrypt(encrypted2, uniqueSecret)).toBe('second-value')

      expect(scryptSpy).toHaveBeenCalledTimes(1)
    })
  })

  describe('isEncrypted', () => {
    it('returns true for a valid encrypted string', () => {
      const encrypted = encrypt('my-secret', 'some-key-at-least-32-chars-long-12345')
      expect(isEncrypted(encrypted)).toBe(true)
    })

    it('returns false for plaintext or malformed formats', () => {
      expect(isEncrypted('plain-secret')).toBe(false)
      expect(isEncrypted('')).toBe(false)
      expect(isEncrypted('some:malformed:parts:extra')).toBe(false)
      expect(isEncrypted('nothex:tag:ciphertext')).toBe(false)
    })
  })
})

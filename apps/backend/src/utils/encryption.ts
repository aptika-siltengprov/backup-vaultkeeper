import crypto from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const KEY_LENGTH = 32
const MAX_CACHED_KEYS = 64

const derivedKeyCache = new Map<string, Buffer>()

// Salt is intentionally static — it provides domain separation for key derivation,
// not per-value uniqueness. The secret itself provides the entropy.
function deriveKey(secret: string): Buffer {
  const cached = derivedKeyCache.get(secret)
  if (cached) {
    return cached
  }
  const key = crypto.scryptSync(secret, 'mee-at-work-backup-salt', KEY_LENGTH)
  if (derivedKeyCache.size >= MAX_CACHED_KEYS) {
    const oldestKey = derivedKeyCache.keys().next().value
    if (oldestKey !== undefined) {
      derivedKeyCache.delete(oldestKey)
    }
  }
  derivedKeyCache.set(secret, key)
  return key
}

export function encrypt(plaintext: string, secret: string): string {
  const key = deriveKey(secret)
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  let encrypted = cipher.update(plaintext, 'utf8', 'hex')
  encrypted += cipher.final('hex')

  const tag = cipher.getAuthTag()

  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`
}

export function decrypt(ciphertext: string, secret: string): string {
  const key = deriveKey(secret)
  const parts = ciphertext.split(':')
  if (parts.length !== 3) {
    throw new Error('Invalid ciphertext format')
  }

  const iv = Buffer.from(parts[0], 'hex')
  const tag = Buffer.from(parts[1], 'hex')
  const encryptedText = parts[2]

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)

  let decrypted = decipher.update(encryptedText, 'hex', 'utf8')
  decrypted += decipher.final('utf8')

  return decrypted
}

export function isEncrypted(value: string): boolean {
  if (!value) return false
  const parts = value.split(':')
  if (parts.length !== 3) return false
  const hexRegex = /^[0-9a-fA-F]+$/
  return parts.every((part) => hexRegex.test(part))
}

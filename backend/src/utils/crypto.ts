import crypto from 'node:crypto'

export function generateKey(): string {
  const randomHex = crypto.randomBytes(32).toString('hex')
  return `mw_${randomHex}`
}

export function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex')
}

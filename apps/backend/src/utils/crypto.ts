import crypto from 'node:crypto'

export function generateKey(): string {
  const randomHex = crypto.randomBytes(32).toString('hex')
  return `mw_${randomHex}`
}

export function generateAgentKey(): string {
  const randomHex = crypto.randomBytes(32).toString('hex')
  return `mw_ag_${randomHex}`
}

export function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex')
}

export function generateTriggerToken(): string {
  const randomHex = crypto.randomBytes(16).toString('hex')
  return `tr_${randomHex}`
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex')
  const bufB = Buffer.from(b, 'hex')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

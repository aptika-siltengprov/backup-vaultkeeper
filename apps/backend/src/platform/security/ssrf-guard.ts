import { isIP } from 'node:net'
import { lookup } from 'node:dns/promises'
import { config } from '../../config/index.js'

export interface SSRFGuardOptions {
  enabled?: boolean
  label?: string
}

interface BlockedRange {
  type: 'cidr4' | 'ipv4' | 'ipv6' | 'ipv6prefix'
  cidr?: string
  prefix?: string
  bits?: number
  ip?: string
  name: string
}

function ipToLong(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0
}

function cidrContains4(cidr: string, ip: string): boolean {
  const [range, bits] = cidr.split('/')
  const mask = ~(2 ** (32 - parseInt(bits, 10)) - 1) >>> 0
  return (ipToLong(range) & mask) === (ipToLong(ip) & mask)
}

function isIPv6Blocked(ip: string): boolean {
  const normalized = ip.toLowerCase()
  if (normalized === '::' || normalized === '::1') return true
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true
  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true
  }
  return false
}

function stripIPv4Mapped(ip: string): string {
  const prefix = '::ffff:'
  if (ip.toLowerCase().startsWith(prefix) && isIP(ip.slice(prefix.length)) === 4) {
    return ip.slice(prefix.length)
  }
  return ip
}

const BLOCKED_RANGES: BlockedRange[] = [
  { type: 'cidr4', cidr: '0.0.0.0/8', name: 'current network' },
  { type: 'cidr4', cidr: '127.0.0.0/8', name: 'loopback' },
  { type: 'cidr4', cidr: '10.0.0.0/8', name: 'private' },
  { type: 'cidr4', cidr: '172.16.0.0/12', name: 'private' },
  { type: 'cidr4', cidr: '192.168.0.0/16', name: 'private' },
  { type: 'cidr4', cidr: '169.254.0.0/16', name: 'link-local' },
  { type: 'cidr4', cidr: '100.64.0.0/10', name: 'carrier-grade nat' },
]

const BLOCKED_HOSTNAMES: Record<string, true> = {
  'metadata.google.internal': true,
  'metadata.goog': true,
}
export function isIPBlocked(ip: string): boolean {
  const normalized = stripIPv4Mapped(ip.trim().toLowerCase())
  const ipType = isIP(normalized)
  if (ipType === 4) {
    for (const range of BLOCKED_RANGES) {
      if (range.type === 'cidr4' && range.cidr && cidrContains4(range.cidr, normalized)) {
        return true
      }
    }
    return false
  }
  if (ipType === 6) {
    return isIPv6Blocked(normalized)
  }
  return false
}

export async function validateHostNotSSRF(host: string, options?: SSRFGuardOptions): Promise<void> {
  const enabled = options?.enabled ?? config.ssrfGuardEnabled
  if (!enabled) return

  const label = options?.label ?? 'Target'
  let hostname = host.trim().toLowerCase()
  hostname = hostname.replace(/^\[|\]$/g, '')
  hostname = stripIPv4Mapped(hostname)
  if (BLOCKED_HOSTNAMES[hostname]) {
    throw new Error(`${label} resolves to a blocked network range (cloud metadata)`)
  }

  const ipType = isIP(hostname)

  if (ipType === 4) {
    for (const range of BLOCKED_RANGES) {
      if (range.type === 'cidr4' && range.cidr && cidrContains4(range.cidr, hostname)) {
        throw new Error(`${label} resolves to a blocked network range (${range.name})`)
      }
    }
    return
  }

  if (ipType === 6) {
    if (isIPv6Blocked(hostname)) {
      throw new Error(`${label} resolves to a blocked network range (IPv6 private/loopback)`)
    }
    return
  }

  const results = await lookup(hostname, { all: true })

  for (const { address } of results) {
    const resolved = stripIPv4Mapped(address)

    if (isIP(resolved) === 4) {
      for (const range of BLOCKED_RANGES) {
        if (range.type === 'cidr4' && range.cidr && cidrContains4(range.cidr, resolved)) {
          throw new Error(`${label} resolves to a blocked network range (${range.name})`)
        }
      }
    } else if (isIP(resolved) === 6) {
      if (isIPv6Blocked(resolved)) {
        throw new Error(`${label} resolves to a blocked network range (IPv6 private/loopback)`)
      }
    }
  }
}

export async function validateUrlNotSSRF(url: string, options?: SSRFGuardOptions): Promise<void> {
  const enabled = options?.enabled ?? config.ssrfGuardEnabled
  if (!enabled) return

  const parsed = new URL(url)
  await validateHostNotSSRF(parsed.hostname, {
    enabled,
    label: options?.label ?? 'App URL',
  })
}

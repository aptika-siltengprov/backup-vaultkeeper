import { isIP } from 'node:net'
import { lookup } from 'node:dns/promises'
import { config } from '../../config/index.js'

export interface SSRFGuardOptions {
  enabled?: boolean
  label?: string
}

interface BlockedRange {
  cidr: string
  name: string
}

interface BlockedIPv6Range {
  prefix: bigint
  bits: number
  name: string
}

const IPV4_MAPPED_PREFIX = 0xffff00000000n
const IPV4_MAPPED_MASK = 0xffffffffffffffffffffffff00000000n

function ipToLong(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0
}

function longToIPv4(num: number): string {
  return [(num >>> 24) & 0xff, (num >>> 16) & 0xff, (num >>> 8) & 0xff, num & 0xff].join('.')
}

function cidrContains4(cidr: string, ip: string): boolean {
  const [range, bits] = cidr.split('/')
  const mask = ~(2 ** (32 - parseInt(bits, 10)) - 1) >>> 0
  return (ipToLong(range) & mask) === (ipToLong(ip) & mask)
}

function parseIPv6ToBigInt(ip: string): bigint | null {
  const zoneIndex = ip.indexOf('%')
  const cleaned = (zoneIndex === -1 ? ip : ip.slice(0, zoneIndex)).toLowerCase()
  if (isIP(cleaned) !== 6) return null

  const halves = cleaned.split('::')
  if (halves.length > 2) return null

  const expandPart = (part: string): number[] | null => {
    if (!part) return []
    const segments = part.split(':')
    const hextets: number[] = []
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i]
      if (seg.includes('.')) {
        // Embedded dotted-quad IPv4 is only valid as the final segment
        if (i !== segments.length - 1 || isIP(seg) !== 4) return null
        const octets = seg.split('.').map((o) => parseInt(o, 10))
        hextets.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3])
      } else {
        hextets.push(parseInt(seg, 16))
      }
    }
    return hextets
  }

  const left = expandPart(halves[0])
  if (!left) return null

  let groups: number[]
  if (halves.length === 2) {
    const right = expandPart(halves[1])
    if (!right) return null
    const missing = 8 - left.length - right.length
    if (missing < 0) return null
    groups = [...left, ...Array<number>(missing).fill(0), ...right]
  } else {
    groups = left
  }

  if (groups.length !== 8) return null

  let value = 0n
  for (const group of groups) {
    value = (value << 16n) | BigInt(group & 0xffff)
  }
  return value
}

function parseIPv6Cidr(cidr: string, name: string): BlockedIPv6Range {
  const [addr, bitsRaw] = cidr.split('/')
  const parsed = parseIPv6ToBigInt(addr)
  if (parsed === null) {
    throw new Error(`Invalid IPv6 CIDR configuration: ${cidr}`)
  }
  return { prefix: parsed, bits: parseInt(bitsRaw, 10), name }
}

function ipv6RangeContains(range: BlockedIPv6Range, value: bigint): boolean {
  const shift = BigInt(128 - range.bits)
  return value >> shift === range.prefix >> shift
}

const BLOCKED_RANGES: BlockedRange[] = [
  { cidr: '0.0.0.0/8', name: 'current network' },
  { cidr: '127.0.0.0/8', name: 'loopback' },
  { cidr: '10.0.0.0/8', name: 'private' },
  { cidr: '172.16.0.0/12', name: 'private' },
  { cidr: '192.168.0.0/16', name: 'private' },
  { cidr: '169.254.0.0/16', name: 'link-local' },
  { cidr: '100.64.0.0/10', name: 'carrier-grade nat' },
]

const BLOCKED_IPV6_RANGES: BlockedIPv6Range[] = [
  parseIPv6Cidr('::/96', 'IPv6 IPv4-compatible/loopback/unspecified'),
  parseIPv6Cidr('64:ff9b::/96', 'IPv6 NAT64'),
  parseIPv6Cidr('64:ff9b:1::/48', 'IPv6 NAT64 local-use'),
  parseIPv6Cidr('2001:0000::/32', 'IPv6 Teredo'),
  parseIPv6Cidr('2002::/16', 'IPv6 6to4'),
  parseIPv6Cidr('fc00::/7', 'IPv6 unique local'),
  parseIPv6Cidr('fe80::/10', 'IPv6 link-local'),
  parseIPv6Cidr('ff00::/8', 'IPv6 multicast'),
]

const BLOCKED_HOSTNAMES: Record<string, true> = {
  'metadata.google.internal': true,
  'metadata.goog': true,
}

function getBlockedRangeName(ip: string): string | null {
  const normalized = ip.trim().toLowerCase()
  const ipType = isIP(normalized)

  if (ipType === 4) {
    for (const range of BLOCKED_RANGES) {
      if (cidrContains4(range.cidr, normalized)) {
        return range.name
      }
    }
    return null
  }

  if (ipType === 6) {
    const value = parseIPv6ToBigInt(normalized)
    if (value === null) return 'IPv6 invalid'

    // Unpack both dotted-quad and hex-serialized IPv4-mapped IPv6 (::ffff:0:0/96)
    if ((value & IPV4_MAPPED_MASK) === IPV4_MAPPED_PREFIX) {
      const ipv4 = longToIPv4(Number(value & 0xffffffffn))
      return getBlockedRangeName(ipv4)
    }

    for (const range of BLOCKED_IPV6_RANGES) {
      if (ipv6RangeContains(range, value)) {
        return range.name
      }
    }
    return null
  }

  return null
}

export function isIPBlocked(ip: string): boolean {
  return getBlockedRangeName(ip) !== null
}

export async function validateHostNotSSRF(host: string, options?: SSRFGuardOptions): Promise<void> {
  const enabled = options?.enabled ?? config.ssrfGuardEnabled
  if (!enabled) return

  const label = options?.label ?? 'Target'
  let hostname = host.trim().toLowerCase()
  hostname = hostname.replace(/^\[|\]$/g, '')
  if (BLOCKED_HOSTNAMES[hostname]) {
    throw new Error(`${label} resolves to a blocked network range (cloud metadata)`)
  }

  const ipType = isIP(hostname)
  if (ipType === 4 || ipType === 6) {
    const blocked = getBlockedRangeName(hostname)
    if (blocked) {
      throw new Error(`${label} resolves to a blocked network range (${blocked})`)
    }
    return
  }

  const results = await lookup(hostname, { all: true })

  for (const { address } of results) {
    const blocked = getBlockedRangeName(address)
    if (blocked) {
      throw new Error(`${label} resolves to a blocked network range (${blocked})`)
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

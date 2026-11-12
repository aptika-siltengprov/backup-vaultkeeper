import * as dnsPromises from 'node:dns/promises'
import { performance } from 'node:perf_hooks'
import { validateHostNotSSRF } from '../ssrf-guard.js'
import type { DnsProbeOptions, ProbeResult } from './types.js'

export async function executeDnsProbe(options: DnsProbeOptions): Promise<ProbeResult> {
  const host = options.target_host
  const recordType = (options.dns_record_type || 'A').toUpperCase()
  const expectedValue = options.dns_expected_value?.trim()
  const startTime = performance.now()

  try {
    await validateHostNotSSRF(host, options.ssrfOptions)

    let resolvedStrings: string[] = []

    switch (recordType) {
      case 'A': {
        const addresses = await dnsPromises.resolve4(host)
        resolvedStrings = addresses
        break
      }
      case 'AAAA': {
        const addresses = await dnsPromises.resolve6(host)
        resolvedStrings = addresses
        break
      }
      case 'CNAME': {
        const cnames = await dnsPromises.resolveCname(host)
        resolvedStrings = cnames
        break
      }
      case 'MX': {
        const records = await dnsPromises.resolveMx(host)
        resolvedStrings = records.map((r) => `${r.exchange} (priority: ${r.priority})`)
        break
      }
      case 'TXT': {
        const records = await dnsPromises.resolveTxt(host)
        resolvedStrings = records.map((chunks) => chunks.join(''))
        break
      }
      case 'NS': {
        const nameservers = await dnsPromises.resolveNs(host)
        resolvedStrings = nameservers
        break
      }
      default:
        throw new Error(`Unsupported DNS record type: ${recordType}`)
    }

    const duration = performance.now() - startTime
    const dnsTimeMs = Math.round(duration * 100) / 100

    if (expectedValue) {
      const match = resolvedStrings.some((val) => {
        if (
          recordType === 'A' ||
          recordType === 'AAAA' ||
          recordType === 'CNAME' ||
          recordType === 'NS'
        ) {
          return val.toLowerCase() === expectedValue.toLowerCase()
        }
        return val === expectedValue || val.includes(expectedValue)
      })
      if (!match) {
        return {
          state: 'DOWN',
          dns_time_ms: dnsTimeMs,
          response_time_ms: dnsTimeMs,
          resolved_values: resolvedStrings,
          error_message: `DNS expected value "${expectedValue}" not found in resolved records (${resolvedStrings.join(', ')})`,
        }
      }
    }

    return {
      state: 'UP',
      dns_time_ms: dnsTimeMs,
      response_time_ms: dnsTimeMs,
      resolved_values: resolvedStrings,
    }
  } catch (err) {
    const elapsed = performance.now() - startTime
    return {
      state: 'DOWN',
      response_time_ms: Math.round(elapsed * 100) / 100,
      dns_time_ms: Math.round(elapsed * 100) / 100,
      error_message: err instanceof Error ? err.message : String(err),
    }
  }
}

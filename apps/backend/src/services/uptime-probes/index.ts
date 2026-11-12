import { executeHttpProbe } from './http-probe.js'
import { executeTcpProbe } from './tcp-probe.js'
import { executeDnsProbe } from './dns-probe.js'
import { executeSslProbe } from './ssl-probe.js'
import type { MonitorRecord } from '../../types/uptime-schemas.js'
import type { AnyProbeOptions, CheckCycleOptions, HttpProbeOptions, ProbeResult } from './types.js'

export * from './types.js'
export { executeHttpProbe } from './http-probe.js'
export { executeTcpProbe } from './tcp-probe.js'
export { executeDnsProbe } from './dns-probe.js'
export { executeSslProbe } from './ssl-probe.js'

export type ProbeTarget = (AnyProbeOptions & CheckCycleOptions) | MonitorRecord

export function isMonitorRecord(target: unknown): target is MonitorRecord {
  return (
    typeof target === 'object' &&
    target !== null &&
    'id' in target &&
    'service_id' in target &&
    'type' in target
  )
}

export function toProbeOptions(target: ProbeTarget): AnyProbeOptions & CheckCycleOptions {
  if (isMonitorRecord(target)) {
    const base = {
      retry_attempts: target.retry_attempts,
      retry_interval_ms: target.retry_interval_ms,
      timeout_ms: target.timeout_ms,
    }

    switch (target.type) {
      case 'http': {
        const httpOptions: AnyProbeOptions & CheckCycleOptions = {
          ...base,
          type: 'http',
          target_url: target.target_url || '',
          http_method: target.http_method as HttpProbeOptions['http_method'],
          http_headers: target.http_headers,
          http_body_type: target.http_body_type,
          http_body: target.http_body,
          http_accepted_status_codes: target.http_accepted_status_codes,
          http_follow_redirects: target.http_follow_redirects,
          http_max_redirects: target.http_max_redirects,
          http_verify_tls: target.http_verify_tls,
          auth_type: target.auth_type,
          auth_config: target.auth_config,
          assertions: target.assertions,
        }
        return httpOptions
      }
      case 'tcp': {
        const tcpOptions: AnyProbeOptions & CheckCycleOptions = {
          ...base,
          type: 'tcp',
          target_host: target.target_host || '',
          target_port: target.target_port || 80,
        }
        return tcpOptions
      }
      case 'dns': {
        const dnsOptions: AnyProbeOptions & CheckCycleOptions = {
          ...base,
          type: 'dns',
          target_host: target.target_host || '',
          dns_record_type: target.dns_record_type || 'A',
          dns_expected_value: target.dns_expected_value,
        }
        return dnsOptions
      }
      case 'ssl': {
        const sslOptions: AnyProbeOptions & CheckCycleOptions = {
          ...base,
          type: 'ssl',
          target_host: target.target_host || '',
          target_port: target.target_port || 443,
        }
        return sslOptions
      }
    }
  }

  return target
}

export async function executeProbe(target: ProbeTarget): Promise<ProbeResult> {
  const options = toProbeOptions(target)

  switch (options.type) {
    case 'http': {
      if (!options.target_url) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target URL is required for HTTP monitor',
        }
      }
      return executeHttpProbe(options)
    }

    case 'tcp': {
      if (!options.target_host || !options.target_port) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target host and port are required for TCP monitor',
        }
      }
      return executeTcpProbe(options)
    }

    case 'dns': {
      if (!options.target_host) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target host is required for DNS monitor',
        }
      }
      return executeDnsProbe(options)
    }

    case 'ssl': {
      if (!options.target_host) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target host is required for SSL monitor',
        }
      }
      return executeSslProbe(options)
    }

    default:
      return {
        state: 'DOWN',
        response_time_ms: 0,
        error_message: `Unsupported monitor type: ${(options as { type: string }).type}`,
      }
  }
}

export async function executeCheckCycle(target: ProbeTarget): Promise<ProbeResult> {
  const retryAttempts = target.retry_attempts ?? 1 // Spec default is 1
  const retryIntervalMs = target.retry_interval_ms ?? 5000

  let result = await executeProbe(target)
  let retriesRemaining = retryAttempts

  while (result.state === 'DOWN' && retriesRemaining > 0) {
    if (retryIntervalMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryIntervalMs))
    }
    result = await executeProbe(target)
    retriesRemaining--
  }

  return result
}

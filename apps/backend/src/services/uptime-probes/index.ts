import { executeHttpProbe } from './http-probe.js'
import { executeTcpProbe } from './tcp-probe.js'
import { executeDnsProbe } from './dns-probe.js'
import { executeSslProbe } from './ssl-probe.js'
import type { MonitorRecord } from '../../types/uptime-schemas.js'
import type {
  AnyProbeOptions,
  CheckCycleOptions,
  DnsProbeOptions,
  HttpProbeOptions,
  ProbeResult,
  SslProbeOptions,
  TcpProbeOptions,
} from './types.js'

export * from './types.js'
export { executeHttpProbe } from './http-probe.js'
export { executeTcpProbe } from './tcp-probe.js'
export { executeDnsProbe } from './dns-probe.js'
export { executeSslProbe } from './ssl-probe.js'

export type ProbeTarget = (AnyProbeOptions | MonitorRecord) & CheckCycleOptions

export async function executeProbe(target: ProbeTarget): Promise<ProbeResult> {
  switch (target.type) {
    case 'http': {
      const httpTarget = target as unknown as HttpProbeOptions
      if (!httpTarget.target_url) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target URL is required for HTTP monitor',
        }
      }
      return executeHttpProbe(httpTarget)
    }

    case 'tcp': {
      const tcpTarget = target as unknown as TcpProbeOptions
      if (!tcpTarget.target_host || !tcpTarget.target_port) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target host and port are required for TCP monitor',
        }
      }
      return executeTcpProbe(tcpTarget)
    }

    case 'dns': {
      const dnsTarget = target as unknown as DnsProbeOptions
      if (!dnsTarget.target_host) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target host is required for DNS monitor',
        }
      }
      return executeDnsProbe(dnsTarget)
    }

    case 'ssl': {
      const sslTarget = target as unknown as SslProbeOptions
      if (!sslTarget.target_host) {
        return {
          state: 'DOWN',
          response_time_ms: 0,
          error_message: 'Target host is required for SSL monitor',
        }
      }
      return executeSslProbe(sslTarget)
    }

    default:
      return {
        state: 'DOWN',
        response_time_ms: 0,
        error_message: `Unsupported monitor type: ${(target as { type: string }).type}`,
      }
  }
}

export async function executeCheckCycle(target: ProbeTarget): Promise<ProbeResult> {
  const retryAttempts = target.retry_attempts ?? 0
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

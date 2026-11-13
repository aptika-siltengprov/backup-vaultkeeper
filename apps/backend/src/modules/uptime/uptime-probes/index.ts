import { executeHttpProbe } from './http-probe.js'
import { executeTcpProbe } from './tcp-probe.js'
import { executeDnsProbe } from './dns-probe.js'
import { executeSslProbe } from './ssl-probe.js'
import type { AnyProbeOptions, CheckCycleOptions, ProbeResult } from './types.js'

export * from './types.js'
export { executeHttpProbe } from './http-probe.js'
export { executeTcpProbe } from './tcp-probe.js'
export { executeDnsProbe } from './dns-probe.js'
export { executeSslProbe } from './ssl-probe.js'

export type ProbeTarget = AnyProbeOptions & CheckCycleOptions

export async function executeProbe(options: AnyProbeOptions): Promise<ProbeResult> {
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

import net from 'node:net'
import { performance } from 'node:perf_hooks'
import { validateHostNotSSRF } from '../../../services/ssrf-guard.js'
import { roundMs, type ProbeResult, type TcpProbeOptions } from './types.js'

export async function executeTcpProbe(options: TcpProbeOptions): Promise<ProbeResult> {
  const host = options.target_host
  const port = options.target_port
  const timeoutMs = options.timeout_ms || 10000
  const startTime = performance.now()

  try {
    await validateHostNotSSRF(host, options.ssrfOptions)

    return await new Promise<ProbeResult>((resolve) => {
      let connectTime = 0
      let socket: net.Socket | null = null
      let timedOut = false

      const cleanup = () => {
        if (socket) {
          socket.removeAllListeners()
          socket.destroy()
          socket = null
        }
      }

      socket = net.createConnection({ host, port, timeout: timeoutMs }, () => {
        connectTime = performance.now() - startTime
        cleanup()
        resolve({
          state: 'UP',
          response_time_ms: roundMs(connectTime),
          tcp_time_ms: roundMs(connectTime),
        })
      })

      socket.on('timeout', () => {
        timedOut = true
        cleanup()
        const elapsed = performance.now() - startTime
        resolve({
          state: 'DOWN',
          response_time_ms: roundMs(elapsed),
          error_message: `TCP connection timed out after ${timeoutMs}ms`,
        })
      })

      socket.on('error', (err) => {
        cleanup()
        const elapsed = performance.now() - startTime
        resolve({
          state: 'DOWN',
          response_time_ms: roundMs(elapsed),
          error_message: timedOut ? `TCP connection timed out after ${timeoutMs}ms` : err.message,
        })
      })
    })
  } catch (err) {
    const elapsed = performance.now() - startTime
    return {
      state: 'DOWN',
      response_time_ms: roundMs(elapsed),
      error_message: err instanceof Error ? err.message : String(err),
    }
  }
}

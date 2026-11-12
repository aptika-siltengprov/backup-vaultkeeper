import tls from 'node:tls'
import { performance } from 'node:perf_hooks'
import { validateHostNotSSRF } from '../ssrf-guard.js'
import type { ProbeResult, SslProbeOptions } from './types.js'

export async function executeSslProbe(options: SslProbeOptions): Promise<ProbeResult> {
  const host = options.target_host
  const port = options.target_port || 443
  const timeoutMs = options.timeout_ms || 10000
  const startTime = performance.now()

  try {
    await validateHostNotSSRF(host, options.ssrfOptions)

    return await new Promise<ProbeResult>((resolve) => {
      let socket: tls.TLSSocket | null = null
      let timedOut = false

      const cleanup = () => {
        if (socket) {
          socket.removeAllListeners()
          socket.destroy()
          socket = null
        }
      }

      socket = tls.connect(
        {
          host,
          port,
          servername: host,
          timeout: timeoutMs,
          rejectUnauthorized: false, // Ensure handshake completes so certificate chain can be inspected
        },
        () => {
          const tlsTime = performance.now() - startTime
          const cert = socket?.getPeerCertificate(true)

          if (!cert || !cert.valid_to) {
            cleanup()
            resolve({
              state: 'DOWN',
              response_time_ms: Math.round(tlsTime * 100) / 100,
              tls_time_ms: Math.round(tlsTime * 100) / 100,
              error_message: 'No peer SSL certificate presented by host',
            })
            return
          }

          const validTo = new Date(cert.valid_to)
          const now = Date.now()
          const daysRemaining = Math.floor((validTo.getTime() - now) / (1000 * 60 * 60 * 24))
          const expiresAt = validTo.toISOString()

          if (validTo.getTime() <= now) {
            cleanup()
            resolve({
              state: 'DOWN',
              response_time_ms: Math.round(tlsTime * 100) / 100,
              tls_time_ms: Math.round(tlsTime * 100) / 100,
              ssl_expires_at: expiresAt,
              ssl_days_remaining: daysRemaining,
              error_message: `SSL certificate is expired (expired on ${expiresAt})`,
            })
            return
          }

          if (socket?.authorized === false) {
            const authErr = socket.authorizationError || 'SSL certificate verification failed'
            cleanup()
            resolve({
              state: 'DOWN',
              response_time_ms: Math.round(tlsTime * 100) / 100,
              tls_time_ms: Math.round(tlsTime * 100) / 100,
              ssl_expires_at: expiresAt,
              ssl_days_remaining: daysRemaining,
              error_message: `SSL certificate unauthorized: ${authErr}`,
            })
            return
          }

          cleanup()
          resolve({
            state: 'UP',
            response_time_ms: Math.round(tlsTime * 100) / 100,
            tls_time_ms: Math.round(tlsTime * 100) / 100,
            ssl_expires_at: expiresAt,
            ssl_days_remaining: daysRemaining,
          })
        },
      )

      socket.on('timeout', () => {
        timedOut = true
        cleanup()
        const elapsed = performance.now() - startTime
        resolve({
          state: 'DOWN',
          response_time_ms: Math.round(elapsed * 100) / 100,
          error_message: `SSL connection timed out after ${timeoutMs}ms`,
        })
      })

      socket.on('error', (err) => {
        cleanup()
        const elapsed = performance.now() - startTime
        resolve({
          state: 'DOWN',
          response_time_ms: Math.round(elapsed * 100) / 100,
          error_message: timedOut ? `SSL connection timed out after ${timeoutMs}ms` : err.message,
        })
      })
    })
  } catch (err) {
    const elapsed = performance.now() - startTime
    return {
      state: 'DOWN',
      response_time_ms: Math.round(elapsed * 100) / 100,
      error_message: err instanceof Error ? err.message : String(err),
    }
  }
}

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import net from 'node:net'
import type { AddressInfo } from 'node:net'
import { executeTcpProbe } from './tcp-probe.js'

describe('tcp-probe', () => {
  let tcpServer: net.Server
  let port: number

  beforeAll(async () => {
    tcpServer = net.createServer((socket) => {
      // Just keep connection alive briefly
      setTimeout(() => socket.end(), 100)
    })

    await new Promise<void>((resolve) => {
      tcpServer.listen(0, '127.0.0.1', () => {
        port = (tcpServer.address() as AddressInfo).port
        resolve()
      })
    })
  })

  afterAll(async () => {
    await new Promise<void>((resolve) => tcpServer.close(() => resolve()))
  })

  it('connects to listening TCP port and measures latency', async () => {
    const result = await executeTcpProbe({
      target_host: '127.0.0.1',
      target_port: port,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    expect(result.response_time_ms).toBeGreaterThanOrEqual(0)
    expect(result.tcp_time_ms).toBeGreaterThanOrEqual(0)
    expect(result.error_message).toBeUndefined()
  })

  it('fails when target port is closed', async () => {
    // Pick an unlikely open port
    const result = await executeTcpProbe({
      target_host: '127.0.0.1',
      target_port: 59999,
      timeout_ms: 500,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toBeDefined()
  })

  it('blocks target host when SSRF guard is enabled and host is loopback', async () => {
    const result = await executeTcpProbe({
      target_host: '127.0.0.1',
      target_port: port,
      ssrfOptions: { enabled: true },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('blocked network range')
  })
})

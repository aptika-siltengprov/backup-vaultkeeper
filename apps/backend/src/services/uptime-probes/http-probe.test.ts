import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { executeHttpProbe } from './http-probe.js'
import { encrypt } from '../../utils/encryption.js'
import { config } from '../../config/index.js'

describe('http-probe', () => {
  let server: http.Server
  let serverPort: number
  let baseUrl: string
  const receivedRequests: Array<{
    url?: string
    method?: string
    headers: http.IncomingHttpHeaders
    body: string
  }> = []

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let body = ''
      req.on('data', (chunk) => {
        body += chunk
      })
      req.on('end', () => {
        receivedRequests.push({
          url: req.url,
          method: req.method,
          headers: req.headers,
          body,
        })

        if (req.url === '/redirect-loop') {
          res.writeHead(302, { Location: '/redirect-loop' })
          res.end('Redirecting...')
          return
        }

        if (req.url === '/redirect-to-target') {
          res.writeHead(302, { Location: '/target' })
          res.end('Redirecting...')
          return
        }

        if (req.url === '/redirect-to-ssrf') {
          res.writeHead(302, { Location: 'http://127.0.0.1/evil' })
          res.end('Redirecting to evil...')
          return
        }

        if (req.url === '/slow') {
          setTimeout(() => {
            res.writeHead(200, { 'Content-Type': 'text/plain' })
            res.end('Slow response')
          }, 500)
          return
        }

        if (req.url === '/target') {
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'X-Custom-Server': 'Vaultkeeper-Probe-Test',
          })
          res.end(JSON.stringify({ status: 'healthy', version: 2 }))
          return
        }

        if (req.url === '/status-404') {
          res.writeHead(404, { 'Content-Type': 'text/plain' })
          res.end('Not Found')
          return
        }

        res.writeHead(200, { 'Content-Type': 'text/plain' })
        res.end('OK')
      })
    })

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = (server.address() as AddressInfo).port
        baseUrl = `http://127.0.0.1:${serverPort}`
        resolve()
      })
    })
  })

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  it('executes simple GET probe, captures timings and reports UP', async () => {
    const result = await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      http_method: 'GET',
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    expect(result.status_code).toBe(200)
    expect(result.response_time_ms).toBeGreaterThanOrEqual(0)
    expect(result.ttfb_ms).toBeGreaterThanOrEqual(0)
    expect(result.response_size_bytes).toBeGreaterThan(0)
  })

  it('supports custom methods, headers, and request body', async () => {
    receivedRequests.length = 0

    const result = await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      http_method: 'POST',
      http_headers: { 'X-Requested-By': 'Vitest-Agent' },
      http_body_type: 'json',
      http_body: JSON.stringify({ ping: true }),
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    const lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.method).toBe('POST')
    expect(lastReq?.headers['x-requested-by']).toBe('Vitest-Agent')
    expect(lastReq?.headers['content-type']).toBe('application/json')
    expect(JSON.parse(lastReq?.body || '{}')).toEqual({ ping: true })
  })

  it('injects Bearer authentication header', async () => {
    receivedRequests.length = 0

    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'bearer',
      auth_config: { token: 'secret-token-xyz' },
      ssrfOptions: { enabled: false },
    })

    const lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.headers.authorization).toBe('Bearer secret-token-xyz')
  })

  it('injects Basic authentication header', async () => {
    receivedRequests.length = 0

    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'basic',
      auth_config: { username: 'admin', password: 'password123' },
      ssrfOptions: { enabled: false },
    })

    const lastReq = receivedRequests[receivedRequests.length - 1]
    const expectedAuth = `Basic ${Buffer.from('admin:password123').toString('base64')}`
    expect(lastReq?.headers.authorization).toBe(expectedAuth)
  })

  it('injects API key authentication header and query param', async () => {
    receivedRequests.length = 0

    // In header
    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'api_key',
      auth_config: { key: 'apikey123', header_name: 'X-My-Key', in: 'header' },
      ssrfOptions: { enabled: false },
    })
    let lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.headers['x-my-key']).toBe('apikey123')

    // In query
    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'api_key',
      auth_config: { key: 'secretkey', query_param_name: 'token_param', in: 'query' },
      ssrfOptions: { enabled: false },
    })
    lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.url).toContain('token_param=secretkey')
  })

  it('decrypts encrypted auth_config_encrypted', async () => {
    receivedRequests.length = 0

    const rawConfig = { token: 'decrypted-token-abc' }
    const encryptedConfig = encrypt(JSON.stringify(rawConfig), config.betterAuthSecret)

    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'bearer',
      auth_config_encrypted: encryptedConfig,
      ssrfOptions: { enabled: false },
    })

    const lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.headers.authorization).toBe('Bearer decrypted-token-abc')
  })

  it('injects API key in header using header_name and header_value', async () => {
    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'api_key',
      auth_config: {
        header_name: 'X-Custom-Key',
        header_value: 'secret-key-123',
      },
      ssrfOptions: { enabled: false },
    })

    const lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.headers['x-custom-key']).toBe('secret-key-123')
  })

  it('injects API key in query using query_param_name and query_param_value', async () => {
    await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      auth_type: 'api_key',
      auth_config: {
        query_param_name: 'api_token',
        query_param_value: 'token-456',
      },
      ssrfOptions: { enabled: false },
    })

    const lastReq = receivedRequests[receivedRequests.length - 1]
    expect(lastReq?.url).toContain('api_token=token-456')
  })

  it('measures tcp_time_ms accurately on IP-based target without lookup event', async () => {
    // Wait so process performance.now() is > 300ms
    await new Promise((resolve) => setTimeout(resolve, 300))

    const result = await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    // tcp_time_ms must be actual connect time (< 100ms), NOT the absolute timestamp (> 300ms)
    expect(result.tcp_time_ms).toBeDefined()
    expect(result.tcp_time_ms!).toBeLessThan(100)
    expect(result.dns_time_ms).toBeUndefined()
  })

  it('follows redirects when enabled', async () => {
    const result = await executeHttpProbe({
      target_url: `${baseUrl}/redirect-to-target`,
      http_follow_redirects: true,
      http_max_redirects: 5,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('UP')
    expect(result.status_code).toBe(200)
  })

  it('fails when redirect limit is exceeded', async () => {
    const result = await executeHttpProbe({
      target_url: `${baseUrl}/redirect-loop`,
      http_follow_redirects: true,
      http_max_redirects: 3,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('Redirect limit')
  })

  it('evaluates assertions in memory and fails when an assertion fails', async () => {
    const result = await executeHttpProbe({
      target_url: `${baseUrl}/target`,
      assertions: [
        { type: 'status_code', value: '200' },
        { type: 'jsonpath', path: '$.status', operator: 'eq', value: 'healthy' },
        { type: 'keyword_present', value: 'nonexistent-keyword' },
      ],
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.status_code).toBe(200)
    expect(result.assertions_result).toHaveLength(3)
    expect(result.assertions_result?.[0]?.passed).toBe(true)
    expect(result.assertions_result?.[1]?.passed).toBe(true)
    expect(result.assertions_result?.[2]?.passed).toBe(false)
  })

  it('blocks probe if initial URL violates SSRF guard', async () => {
    const result = await executeHttpProbe({
      target_url: 'http://127.0.0.1:8080/probe',
      ssrfOptions: { enabled: true },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('blocked network range')
  })

  it('blocks probe if redirect target violates SSRF guard', async () => {
    const result = await executeHttpProbe({
      target_url: `${baseUrl}/redirect-to-ssrf`,
      http_follow_redirects: true,
      // SSRF guard enabled on redirect:
      ssrfOptions: { enabled: true },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toContain('blocked network range')
  })

  it('fails with timeout error when server exceeds timeout_ms', async () => {
    const result = await executeHttpProbe({
      target_url: `${baseUrl}/slow`,
      timeout_ms: 100,
      ssrfOptions: { enabled: false },
    })

    expect(result.state).toBe('DOWN')
    expect(result.error_message).toMatch(/timed out|timeout/i)
  })
})

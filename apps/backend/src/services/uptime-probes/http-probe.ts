import http from 'node:http'
import https from 'node:https'
import { performance } from 'node:perf_hooks'
import { validateUrlNotSSRF } from '../ssrf-guard.js'
import {
  evaluateAssertions,
  evaluateStatusCodeRule,
  type AssertionResult,
} from '../uptime-assertions.js'
import { decrypt, isEncrypted } from '../../utils/encryption.js'
import { config } from '../../config/index.js'
import { roundMs, type HttpProbeOptions, type ProbeResult } from './types.js'

interface AuthData {
  token?: string
  username?: string
  password?: string
  key?: string
  header_name?: string
  header_value?: string
  query_param_name?: string
  query_param_value?: string
  in?: 'header' | 'query'
}

function resolveAuthConfig(options: HttpProbeOptions): AuthData | null {
  if (options.auth_config) {
    return options.auth_config
  }

  if (options.auth_config_encrypted) {
    try {
      const raw = isEncrypted(options.auth_config_encrypted)
        ? decrypt(options.auth_config_encrypted, config.betterAuthSecret)
        : options.auth_config_encrypted
      return JSON.parse(raw) as AuthData
    } catch {
      return null
    }
  }

  return null
}

interface SingleAttemptResult {
  statusCode: number
  headers: http.IncomingHttpHeaders
  body: string
  dns_time_ms?: number
  tcp_time_ms?: number
  tls_time_ms?: number
  ttfb_ms: number
  response_time_ms: number
  response_size_bytes: number
}

function executeSingleHttpRequest(
  requestUrl: string,
  method: string,
  headers: Record<string, string>,
  body: string | null,
  timeoutMs: number,
  verifyTls: boolean,
): Promise<SingleAttemptResult> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(requestUrl)
    const isHttps = parsed.protocol === 'https:'
    const client = isHttps ? https : http

    const startTime = performance.now()
    let dnsStart = 0
    let dnsEnd = 0
    let tcpStart = 0
    let tcpEnd = 0
    let tlsStart = 0
    let tlsEnd = 0
    let ttfb = 0
    let totalBytes = 0

    const reqOptions: http.RequestOptions = {
      method,
      headers,
      timeout: timeoutMs,
      agent: false, // Ensure dedicated socket connection for accurate connection timing
    }

    if (isHttps) {
      ;(reqOptions as https.RequestOptions).rejectUnauthorized = verifyTls
    }

    let timedOut = false
    const req = client.request(requestUrl, reqOptions, (res) => {
      ttfb = performance.now() - startTime

      let bodyData = ''
      res.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length
        bodyData += chunk.toString('utf8')
      })

      res.on('end', () => {
        const totalDuration = performance.now() - startTime
        resolve({
          statusCode: res.statusCode || 0,
          headers: res.headers,
          body: bodyData,
          dns_time_ms: dnsEnd > dnsStart ? roundMs(dnsEnd - dnsStart) : undefined,
          tcp_time_ms: tcpEnd > tcpStart ? roundMs(tcpEnd - tcpStart) : undefined,
          tls_time_ms: tlsEnd > tlsStart ? roundMs(tlsEnd - tlsStart) : undefined,
          ttfb_ms: roundMs(ttfb),
          response_time_ms: roundMs(totalDuration),
          response_size_bytes: totalBytes,
        })
      })
    })

    req.on('socket', (socket) => {
      dnsStart = performance.now()
      tcpStart = performance.now()
      socket.on('lookup', () => {
        dnsEnd = performance.now()
        tcpStart = performance.now()
      })
      socket.on('connect', () => {
        tcpEnd = performance.now()
        if (isHttps) {
          tlsStart = performance.now()
        }
      })
      socket.on('secureConnect', () => {
        tlsEnd = performance.now()
      })
    })

    req.on('timeout', () => {
      timedOut = true
      req.destroy(new Error(`HTTP request timed out after ${timeoutMs}ms`))
    })

    req.on('error', (err) => {
      if (timedOut) {
        reject(new Error(`HTTP request timed out after ${timeoutMs}ms`))
      } else {
        reject(err)
      }
    })

    if (body && method !== 'GET' && method !== 'HEAD') {
      req.write(body)
    }
    req.end()
  })
}

export async function executeHttpProbe(options: HttpProbeOptions): Promise<ProbeResult> {
  const method = (options.http_method || 'GET').toUpperCase()
  const timeoutMs = options.timeout_ms || 10000
  const followRedirects = options.http_follow_redirects !== false
  const maxRedirects = options.http_max_redirects ?? 10
  const verifyTls = options.http_verify_tls !== false
  const acceptedStatusCodes = options.http_accepted_status_codes || '200-299'

  let currentUrl = options.target_url
  let currentMethod = method
  let currentBody = options.http_body || null

  const headers: Record<string, string> = {}
  if (options.http_headers) {
    for (const [k, v] of Object.entries(options.http_headers)) {
      headers[k] = v
    }
  }

  // Handle Authentication
  const authConfig = resolveAuthConfig(options)
  if (options.auth_type === 'bearer' && authConfig?.token) {
    headers['authorization'] = `Bearer ${authConfig.token}`
  } else if (options.auth_type === 'basic' && authConfig?.username !== undefined) {
    const creds = `${authConfig.username}:${authConfig.password || ''}`
    headers['authorization'] = `Basic ${Buffer.from(creds).toString('base64')}`
  } else if (options.auth_type === 'api_key' && authConfig) {
    const keyValue = authConfig.header_value ?? authConfig.query_param_value ?? authConfig.key ?? ''
    if (keyValue) {
      const inQuery =
        authConfig.in === 'query' ||
        Boolean(authConfig.query_param_value) ||
        (!authConfig.header_name &&
          !authConfig.header_value &&
          Boolean(authConfig.query_param_name))
      if (inQuery) {
        const paramName = authConfig.query_param_name || 'api_key'
        try {
          const urlObj = new URL(currentUrl)
          urlObj.searchParams.set(paramName, keyValue)
          currentUrl = urlObj.toString()
        } catch {
          // Fall back to string append
          const sep = currentUrl.includes('?') ? '&' : '?'
          currentUrl = `${currentUrl}${sep}${encodeURIComponent(paramName)}=${encodeURIComponent(keyValue)}`
        }
      } else {
        const headerName = (authConfig.header_name || 'X-API-Key').toLowerCase()
        headers[headerName] = keyValue
      }
    }
  }

  if (options.http_body_type === 'json') {
    const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
    if (!hasContentType) {
      headers['content-type'] = 'application/json'
    }
  }

  const overallStartTime = performance.now()
  let redirectCount = 0

  let lastAttempt: SingleAttemptResult | null = null

  try {
    while (true) {
      // Validate SSRF guard before every network hop
      await validateUrlNotSSRF(currentUrl, options.ssrfOptions)

      lastAttempt = await executeSingleHttpRequest(
        currentUrl,
        currentMethod,
        headers,
        currentBody,
        timeoutMs,
        verifyTls,
      )

      const isRedirect =
        [301, 302, 303, 307, 308].includes(lastAttempt.statusCode) &&
        Boolean(lastAttempt.headers.location)

      if (isRedirect && followRedirects) {
        if (redirectCount >= maxRedirects) {
          throw new Error(`Redirect limit exceeded (${maxRedirects})`)
        }
        redirectCount++
        const location = lastAttempt.headers.location as string
        const nextUrl = new URL(location, currentUrl).toString()

        if (lastAttempt.statusCode === 303) {
          currentMethod = 'GET'
          currentBody = null
        }
        currentUrl = nextUrl
        continue
      }

      break
    }

    const totalResponseTime = roundMs(performance.now() - overallStartTime)

    // Evaluate Status Code Rule
    const statusPassed = evaluateStatusCodeRule(lastAttempt.statusCode, acceptedStatusCodes)

    // Evaluate Assertions
    let assertionResults: AssertionResult[] | undefined
    let assertionsPassed = true

    if (options.assertions && options.assertions.length > 0) {
      assertionResults = evaluateAssertions(options.assertions, {
        statusCode: lastAttempt.statusCode,
        headers: lastAttempt.headers,
        body: lastAttempt.body,
      })
      assertionsPassed = assertionResults.every((a) => a.passed)
    }

    const isHealthy = statusPassed && assertionsPassed

    let errorMessage: string | undefined
    if (!statusPassed) {
      errorMessage = `Received unexpected HTTP status code ${lastAttempt.statusCode} (expected: ${acceptedStatusCodes})`
    } else if (!assertionsPassed && assertionResults) {
      const failed = assertionResults.filter((a) => !a.passed)
      errorMessage = failed.map((f) => f.message || `Assertion of type ${f.type} failed`).join('; ')
    }

    return {
      state: isHealthy ? 'UP' : 'DOWN',
      status_code: lastAttempt.statusCode,
      response_time_ms: totalResponseTime,
      dns_time_ms: lastAttempt.dns_time_ms,
      tcp_time_ms: lastAttempt.tcp_time_ms,
      tls_time_ms: lastAttempt.tls_time_ms,
      ttfb_ms: lastAttempt.ttfb_ms,
      response_size_bytes: lastAttempt.response_size_bytes,
      assertions_result: assertionResults,
      error_message: errorMessage,
    }
  } catch (err) {
    const elapsed = roundMs(performance.now() - overallStartTime)
    return {
      state: 'DOWN',
      status_code: lastAttempt?.statusCode,
      response_time_ms: elapsed,
      error_message: err instanceof Error ? err.message : String(err),
    }
  }
}

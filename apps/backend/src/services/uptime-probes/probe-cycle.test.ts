import { describe, it, expect, vi } from 'vitest'
import { executeCheckCycle, executeProbe } from './index.js'
import * as httpProbeModule from './http-probe.js'
import * as tcpProbeModule from './tcp-probe.js'
import * as dnsProbeModule from './dns-probe.js'
import * as sslProbeModule from './ssl-probe.js'

describe('uptime-probes / executeCheckCycle & executeProbe', () => {
  it('dispatches to http-probe for http monitor', async () => {
    const spy = vi.spyOn(httpProbeModule, 'executeHttpProbe').mockResolvedValue({
      state: 'UP',
      response_time_ms: 120,
      status_code: 200,
    })

    const result = await executeProbe({
      type: 'http',
      target_url: 'https://example.com',
    })

    expect(spy).toHaveBeenCalled()
    expect(result.state).toBe('UP')
    expect(result.status_code).toBe(200)
  })

  it('dispatches to tcp-probe for tcp monitor', async () => {
    const spy = vi.spyOn(tcpProbeModule, 'executeTcpProbe').mockResolvedValue({
      state: 'UP',
      response_time_ms: 30,
      tcp_time_ms: 30,
    })

    const result = await executeProbe({
      type: 'tcp',
      target_host: 'example.com',
      target_port: 80,
    })

    expect(spy).toHaveBeenCalled()
    expect(result.state).toBe('UP')
  })

  it('dispatches to dns-probe for dns monitor', async () => {
    const spy = vi.spyOn(dnsProbeModule, 'executeDnsProbe').mockResolvedValue({
      state: 'UP',
      response_time_ms: 15,
      resolved_values: ['93.184.216.34'],
    })

    const result = await executeProbe({
      type: 'dns',
      target_host: 'example.com',
      dns_record_type: 'A',
    })

    expect(spy).toHaveBeenCalled()
    expect(result.state).toBe('UP')
  })

  it('dispatches to ssl-probe for ssl monitor', async () => {
    const spy = vi.spyOn(sslProbeModule, 'executeSslProbe').mockResolvedValue({
      state: 'UP',
      response_time_ms: 50,
      ssl_days_remaining: 30,
    })

    const result = await executeProbe({
      type: 'ssl',
      target_host: 'example.com',
      target_port: 443,
    })

    expect(spy).toHaveBeenCalled()
    expect(result.state).toBe('UP')
  })

  it('returns immediately when first attempt succeeds in check cycle', async () => {
    const spy = vi.spyOn(httpProbeModule, 'executeHttpProbe').mockResolvedValue({
      state: 'UP',
      response_time_ms: 100,
      status_code: 200,
    })

    const result = await executeCheckCycle({
      type: 'http',
      target_url: 'https://example.com',
      retry_attempts: 2,
      retry_interval_ms: 50,
    })

    expect(spy).toHaveBeenCalledTimes(1)
    expect(result.state).toBe('UP')
  })

  it('retries when initial attempt fails and succeeds on subsequent retry', async () => {
    const spy = vi
      .spyOn(httpProbeModule, 'executeHttpProbe')
      .mockResolvedValueOnce({
        state: 'DOWN',
        response_time_ms: 100,
        error_message: 'Temporary network glitch',
      })
      .mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 80,
        status_code: 200,
      })

    const result = await executeCheckCycle({
      type: 'http',
      target_url: 'https://example.com',
      retry_attempts: 2,
      retry_interval_ms: 10,
    })

    expect(spy).toHaveBeenCalledTimes(2)
    expect(result.state).toBe('UP')
    expect(result.status_code).toBe(200)
  })

  it('retries up to retry_attempts and returns final failure when all retries fail', async () => {
    const spy = vi.spyOn(httpProbeModule, 'executeHttpProbe').mockResolvedValue({
      state: 'DOWN',
      response_time_ms: 100,
      error_message: 'Host unreachable',
    })

    const result = await executeCheckCycle({
      type: 'http',
      target_url: 'https://example.com',
      retry_attempts: 2,
      retry_interval_ms: 10,
    })

    expect(spy).toHaveBeenCalledTimes(3) // 1 initial + 2 retries
    expect(result.state).toBe('DOWN')
    expect(result.error_message).toBe('Host unreachable')
  })

  it('defaults to 1 retry attempt when retry_attempts is omitted', async () => {
    const spy = vi.spyOn(httpProbeModule, 'executeHttpProbe').mockResolvedValue({
      state: 'DOWN',
      response_time_ms: 100,
      error_message: 'Service down',
    })

    const result = await executeCheckCycle({
      type: 'http',
      target_url: 'https://example.com',
      retry_interval_ms: 10,
    })

    expect(spy).toHaveBeenCalledTimes(2) // 1 initial + 1 default retry
    expect(result.state).toBe('DOWN')
  })

  it('correctly maps and executes a MonitorRecord object without casts', async () => {
    const spy = vi.spyOn(httpProbeModule, 'executeHttpProbe').mockResolvedValue({
      state: 'UP',
      response_time_ms: 50,
      status_code: 200,
    })

    const mockRecord = {
      id: 1,
      project_id: 1,
      service_id: 1,
      name: 'Test Monitor',
      type: 'http' as const,
      state: 'UNKNOWN' as const,
      critical: true,
      environment: null,
      interval_seconds: 60,
      timeout_ms: 10000,
      retry_attempts: 1,
      retry_interval_ms: 5000,
      failure_threshold: 2,
      degraded_threshold_ms: null,
      incident_on_degraded: false,
      target_url: 'https://api.example.com/health',
      target_host: null,
      target_port: null,
      http_method: 'GET',
      http_headers: null,
      http_body: null,
      http_body_type: 'none' as const,
      http_accepted_status_codes: '200-299',
      http_follow_redirects: true,
      http_max_redirects: 10,
      http_verify_tls: true,
      auth_type: 'none' as const,
      auth_config: null,
      assertions: [],
      dns_record_type: null,
      dns_expected_value: null,
      ssl_warn_days: null,
      consecutive_failures: 0,
      last_checked_at: null,
      last_response_time_ms: null,
      ssl_expires_at: null,
      ssl_days_remaining: null,
      tags: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    const result = await executeCheckCycle(mockRecord)
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        target_url: 'https://api.example.com/health',
        type: 'http',
      }),
    )
    expect(result.state).toBe('UP')
  })
})

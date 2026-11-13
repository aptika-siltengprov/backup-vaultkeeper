import type { Assertion, DnsRecordType } from '../../types/uptime-schemas.js'
import type { AssertionResult } from '../uptime-assertions.js'
import type { SSRFGuardOptions } from '../ssrf-guard.js'

export interface ProbeResult {
  state: 'UP' | 'DOWN'
  status_code?: number
  response_time_ms: number
  dns_time_ms?: number
  tcp_time_ms?: number
  tls_time_ms?: number
  ttfb_ms?: number
  response_size_bytes?: number
  assertions_result?: AssertionResult[]
  error_message?: string
  ssl_days_remaining?: number
  ssl_expires_at?: string
  resolved_values?: string[]
}

export interface HttpProbeOptions {
  target_url: string
  http_method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'HEAD' | 'DELETE'
  http_headers?: Record<string, string> | null
  http_body_type?: 'none' | 'json' | 'raw'
  http_body?: string | null
  http_accepted_status_codes?: string
  http_follow_redirects?: boolean
  http_max_redirects?: number
  http_verify_tls?: boolean
  auth_type?: 'none' | 'bearer' | 'api_key' | 'basic'
  auth_config?: Record<string, unknown> | null
  auth_config_encrypted?: string | null
  assertions?: Assertion[]
  timeout_ms?: number
  ssrfOptions?: SSRFGuardOptions
}

export interface TcpProbeOptions {
  target_host: string
  target_port: number
  timeout_ms?: number
  ssrfOptions?: SSRFGuardOptions
}

export interface DnsProbeOptions {
  target_host: string
  dns_record_type?: DnsRecordType
  dns_expected_value?: string | null
  timeout_ms?: number
  ssrfOptions?: SSRFGuardOptions
}

export interface SslProbeOptions {
  target_host: string
  target_port?: number
  timeout_ms?: number
  ssrfOptions?: SSRFGuardOptions
}

export type AnyProbeOptions =
  | ({ type: 'http' } & HttpProbeOptions)
  | ({ type: 'tcp' } & TcpProbeOptions)
  | ({ type: 'dns' } & DnsProbeOptions)
  | ({ type: 'ssl' } & SslProbeOptions)

export interface CheckCycleOptions {
  retry_attempts?: number
  retry_interval_ms?: number
}

export function roundMs(ms: number): number {
  return Math.round(ms * 100) / 100
}

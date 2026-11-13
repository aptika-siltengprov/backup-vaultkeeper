import { describe, expect, it } from 'vitest'
import {
  SECRET_MASK,
  toDefaultAssertions,
  toDefaultFormValues,
  toDefaultTags,
  toInitialMonitorState,
  toMonitorPayload,
} from './monitor-form-adapter'
import type { UptimeMonitor } from '@/types/uptime'

describe('monitor-form-adapter', () => {
  const baseMonitor: UptimeMonitor = {
    id: 10,
    projectId: 1,
    serviceId: 2,
    name: 'Production Web',
    type: 'http',
    state: 'UP',
    intervalSeconds: 60,
    timeoutMs: 5000,
    timeoutSeconds: 5,
    consecutiveFailures: 0,
    isPaused: false,
    isCritical: true,
    environment: 'production',
    targetUrl: 'https://example.com/health',
    targetHost: null,
    targetPort: null,
    httpMethod: 'POST',
    httpPath: null,
    httpHeaders: { 'X-Custom': 'test' },
    httpBodyType: 'json',
    httpAcceptedStatusCodes: '200,201',
    httpFollowRedirects: true,
    httpMaxRedirects: 5,
    httpVerifyTls: true,
    requestBody: '{"status":"ok"}',
    requestHeaders: { 'X-Custom': 'test' },
    authType: 'bearer',
    authConfig: { token: 'existing-secret' },
    expectedStatusCode: 200,
    responseBodyPattern: null,
    assertions: [
      { type: 'status_code', value: '200' },
      { type: 'header', key: 'content-type', value: 'application/json', operator: 'contains' },
      { type: 'jsonpath', path: '$.status', value: 'ok', operator: 'eq' },
    ],
    dnsRecordType: null,
    dnsExpectedValue: null,
    sslWarnDays: null,
    sslDaysRemaining: null,
    sslExpiresAt: null,
    lastCheckAt: null,
    nextCheckAt: null,
    responseTimeMs: 120,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    tags: ['api', 'critical'],
  }

  describe('defaults & hydration', () => {
    it('initializes empty defaults for new monitor', () => {
      const state = toInitialMonitorState(null, { defaultProjectId: 5, defaultServiceId: 6 })

      expect(state.formValues.projectId).toBe(5)
      expect(state.formValues.serviceId).toBe(6)
      expect(state.formValues.type).toBe('http')
      expect(state.formValues.critical).toBe(true)
      expect(state.formValues.timeout_ms).toBe(10000)
      expect(state.assertions).toEqual([])
      expect(state.tags).toEqual([])
      expect(toDefaultTags(null)).toEqual([])
    })

    it('hydrates form values and assertions from existing monitor', () => {
      const state = toInitialMonitorState(baseMonitor)

      expect(state.formValues.name).toBe('Production Web')
      expect(state.formValues.http_method).toBe('POST')
      expect(state.formValues.auth_type).toBe('bearer')
      expect(state.formValues.auth_bearer_token).toBe('')
      expect(JSON.parse(state.formValues.http_headers)).toEqual({ 'X-Custom': 'test' })
      expect(state.tags).toEqual(['api', 'critical'])
      expect(state.assertions).toHaveLength(3)
      expect(state.assertions[1]).toEqual({
        type: 'header',
        key: 'content-type',
        value: 'application/json',
        operator: 'contains',
        path: undefined,
      })
    })

    it('prunes dead fallbacks from authConfig and assertions cleanly', () => {
      const monitorWithDeadKeys: UptimeMonitor = {
        ...baseMonitor,
        authConfig: {
          name: 'dead-name',
          key: 'dead-key',
        },
        assertions: [
          {
            type: 'keyword_present',
            value: 'healthy',
            property: 'dead-property',
            comparison: 'dead-comparison',
            expected: 'dead-expected',
          },
        ],
      }

      const formValues = toDefaultFormValues(monitorWithDeadKeys)
      expect(formValues.auth_api_key_name).toBe('')

      const assertions = toDefaultAssertions(monitorWithDeadKeys)
      expect(assertions[0]).toEqual({
        type: 'keyword_present',
        value: 'healthy',
        key: undefined,
        operator: undefined,
        path: undefined,
      })
    })
  })

  describe('toMonitorPayload', () => {
    it('serializes HTTP monitor payload and formats assertions', () => {
      const { formValues, assertions, tags } = toInitialMonitorState(baseMonitor)
      const res = toMonitorPayload({
        values: formValues,
        selectedType: 'http',
        assertions,
        tags,
        isEditing: false,
      })

      expect(res.success).toBe(true)
      if (!res.success) return

      expect(res.payload.type).toBe('http')
      expect(res.payload.target_url).toBe('https://example.com/health')
      expect(res.payload.http_method).toBe('POST')
      expect(res.payload.http_headers).toEqual({ 'X-Custom': 'test' })
      expect(res.payload.assertions).toEqual([
        { type: 'status_code', value: '200' },
        { type: 'header', key: 'content-type', value: 'application/json', operator: 'contains' },
        { type: 'jsonpath', path: '$.status', value: 'ok', operator: 'eq' },
      ])
      // Pruned non-HTTP fields
      expect(res.payload.target_host).toBeUndefined()
      expect(res.payload.target_port).toBeUndefined()
    })

    it('injects SECRET_MASK when editing existing monitor with unchanged auth_type', () => {
      const { formValues, assertions, tags } = toInitialMonitorState(baseMonitor)
      const res = toMonitorPayload({
        values: formValues,
        selectedType: 'http',
        assertions,
        tags,
        isEditing: true,
        monitor: baseMonitor,
      })

      expect(res.success).toBe(true)
      if (!res.success) return

      expect(res.payload.auth_config).toEqual({ token: SECRET_MASK })
    })

    it('does NOT inject SECRET_MASK when editing and auth_type changed', () => {
      const { formValues, assertions, tags } = toInitialMonitorState(baseMonitor)
      formValues.auth_type = 'basic'
      formValues.auth_basic_username = 'admin'
      formValues.auth_basic_password = ''

      const res = toMonitorPayload({
        values: formValues,
        selectedType: 'http',
        assertions,
        tags,
        isEditing: true,
        monitor: baseMonitor,
      })

      expect(res.success).toBe(true)
      if (!res.success) return

      // Secret password was empty and auth type changed from bearer -> basic, so no mask sent
      expect(res.payload.auth_config).toEqual({
        username: 'admin',
        password: '',
      })
    })

    it('serializes TCP monitor and prunes HTTP/DNS/SSL fields', () => {
      const { formValues, assertions, tags } = toInitialMonitorState(null)
      formValues.projectId = 1
      formValues.serviceId = 2
      formValues.name = 'Database Port'
      formValues.target_host = 'db.internal'
      formValues.target_port = '5432'

      const res = toMonitorPayload({
        values: formValues,
        selectedType: 'tcp',
        assertions,
        tags,
      })

      expect(res.success).toBe(true)
      if (!res.success) return

      expect(res.payload.type).toBe('tcp')
      expect(res.payload.target_host).toBe('db.internal')
      expect(res.payload.target_port).toBe(5432)
      expect(res.payload.target_url).toBeUndefined()
      expect(res.payload.assertions).toBeUndefined()
    })

    it('serializes DNS and SSL monitor fields correctly', () => {
      const { formValues, assertions, tags } = toInitialMonitorState(null)
      formValues.projectId = 1
      formValues.serviceId = 2
      formValues.name = 'SSL Certificate'
      formValues.target_host = 'example.com'
      formValues.target_port = ''
      formValues.ssl_warn_days = 30

      const res = toMonitorPayload({
        values: formValues,
        selectedType: 'ssl',
        assertions,
        tags,
      })

      expect(res.success).toBe(true)
      if (!res.success) return

      expect(res.payload.type).toBe('ssl')
      expect(res.payload.target_host).toBe('example.com')
      expect(res.payload.target_port).toBe(443)
      expect(res.payload.ssl_warn_days).toBe(30)
    })

    it('returns validation error on malformed custom headers JSON', () => {
      const { formValues, assertions, tags } = toInitialMonitorState(null)
      formValues.projectId = 1
      formValues.serviceId = 2
      formValues.name = 'Invalid Headers'
      formValues.http_headers = 'not valid json{'

      const res = toMonitorPayload({
        values: formValues,
        selectedType: 'http',
        assertions,
        tags,
      })

      expect(res.success).toBe(false)
      if (res.success) return

      expect(res.fieldErrors.http_headers).toEqual(['Custom headers must be a valid JSON object'])
    })
  })
})

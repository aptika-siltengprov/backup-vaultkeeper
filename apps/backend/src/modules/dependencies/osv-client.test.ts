import { describe, expect, it, vi } from 'vitest'
import { MAX_OSV_RESPONSE_BYTES, queryOsvVulnerabilities } from './osv-client.js'

function mockOsvFetch(
  detailById: Record<string, Record<string, unknown>>,
): ReturnType<typeof vi.fn<typeof fetch>> {
  return vi.fn<typeof fetch>(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url === 'https://api.osv.dev/v1/querybatch') {
      return new Response(
        JSON.stringify({
          results: [{ vulns: Object.keys(detailById).map((id) => ({ id })) }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    const id = decodeURIComponent(url.replace('https://api.osv.dev/v1/vulns/', ''))
    const detail = detailById[id]
    if (!detail) {
      return new Response('Not found', { status: 404 })
    }
    return new Response(JSON.stringify(detail), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
}

describe('queryOsvVulnerabilities severity resolution', () => {
  it.each([
    [
      'CVSS v4.0 high (8.7)',
      'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N',
      'high',
    ],
    [
      'CVSS v4.0 critical (9.3)',
      'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N',
      'critical',
    ],
    [
      'CVSS v4.0 medium (6.9)',
      'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:L/VA:L/SC:N/SI:N/SA:N',
      'medium',
    ],
    [
      'CVSS v4.0 low (2.3)',
      'CVSS:4.0/AV:P/AC:H/AT:P/PR:H/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N',
      'low',
    ],
    ['CVSS v3.1 critical', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 'critical'],
    ['CVSS v3.0 high', 'CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'high'],
    ['numeric score medium', '5.3', 'medium'],
    ['invalid vector unknown', 'CVSS:4.0/INVALID', 'unknown'],
  ] as const)('resolves %s', async (_label, score, expectedSeverity) => {
    const fetchImpl = mockOsvFetch({
      'GHSA-test-1': {
        id: 'GHSA-test-1',
        severity: [{ type: 'CVSS_V4', score }],
      },
    })

    const vulns = await queryOsvVulnerabilities(
      [{ name: 'lodash', version: '4.17.20', ecosystem: 'npm' }],
      fetchImpl,
    )
    expect(vulns).toHaveLength(1)
    expect(vulns[0].severity).toBe(expectedSeverity)
  })

  it('picks the highest severity across multiple CVSS entries', async () => {
    const fetchImpl = mockOsvFetch({
      'GHSA-multi-1': {
        id: 'GHSA-multi-1',
        severity: [
          { type: 'CVSS_V3', score: 'CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N' },
          {
            type: 'CVSS_V4',
            score: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N',
          },
        ],
      },
    })

    const vulns = await queryOsvVulnerabilities(
      [{ name: 'lodash', version: '4.17.20', ecosystem: 'npm' }],
      fetchImpl,
    )
    expect(vulns).toHaveLength(1)
    expect(vulns[0].severity).toBe('high')
  })

  it('matches mixed-case Packagist affected[].package.name when resolving affected[].severity', async () => {
    const fetchImpl = mockOsvFetch({
      'GHSA-php-case-1': {
        id: 'GHSA-php-case-1',
        affected: [
          {
            package: { name: 'Symfony/Http-Kernel', ecosystem: 'Packagist' },
            severity: [
              {
                type: 'CVSS_V4',
                score: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N',
              },
            ],
          },
        ],
      },
    })

    const vulns = await queryOsvVulnerabilities(
      [{ name: 'symfony/http-kernel', version: '6.4.0', ecosystem: 'Packagist' }],
      fetchImpl,
    )
    expect(vulns).toHaveLength(1)
    expect(vulns[0].severity).toBe('high')
  })
})

describe('queryOsvVulnerabilities resilience and abort handling', () => {
  it('enforces byte caps on OSV batch and advisory detail HTTP responses', async () => {
    const oversizedBatchFetch = vi.fn<typeof fetch>(
      async () =>
        new Response('{"results":[]}', {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': String(MAX_OSV_RESPONSE_BYTES + 1),
          },
        }),
    )
    await expect(
      queryOsvVulnerabilities(
        [{ name: 'lodash', version: '4.17.20', ecosystem: 'npm' }],
        oversizedBatchFetch,
      ),
    ).rejects.toThrow(/exceeds maximum allowed size/i)

    const oversizedDetailFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('/querybatch')) {
        return new Response(
          JSON.stringify({ results: [{ vulns: [{ id: 'GHSA-oversized-1' }] }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{"id":"GHSA-oversized-1"}', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(MAX_OSV_RESPONSE_BYTES + 1),
        },
      })
    })
    await expect(
      queryOsvVulnerabilities(
        [{ name: 'lodash', version: '4.17.20', ecosystem: 'npm' }],
        oversizedDetailFetch,
      ),
    ).rejects.toThrow(/osv\.dev outage/i)
  })

  it('aborts immediately without calling fetch when signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort(new Error('scan cancelled'))
    const fetchSpy = vi.fn<typeof fetch>()

    await expect(
      queryOsvVulnerabilities(
        [{ name: 'lodash', version: '4.17.20', ecosystem: 'npm' }],
        fetchSpy,
        controller.signal,
      ),
    ).rejects.toThrow('scan cancelled')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rethrows abort errors from advisory detail lookups instead of reporting an OSV outage', async () => {
    const controller = new AbortController()
    const fetchSpy = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('/querybatch')) {
        return new Response(JSON.stringify({ results: [{ vulns: [{ id: 'GHSA-abort-1' }] }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      controller.abort(new Error('shutdown abort'))
      init?.signal?.throwIfAborted()
      return new Response('{}', { status: 200 })
    })

    await expect(
      queryOsvVulnerabilities(
        [{ name: 'lodash', version: '4.17.20', ecosystem: 'npm' }],
        fetchSpy,
        controller.signal,
      ),
    ).rejects.toThrow('shutdown abort')
  })
})

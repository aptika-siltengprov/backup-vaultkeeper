import { describe, expect, it } from 'vitest'
import { resolveSeverityFromEntries, severityFromCvssVector } from './cvss-severity.js'
import { queryOsvVulnerabilities } from './osv-client.js'

describe('cvss-severity', () => {
  it('scores CVSS v4.0 vectors using official MacroVector rules', () => {
    // Official CVSS 4.0 score: 8.7 (High)
    expect(
      severityFromCvssVector('CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N'),
    ).toBe('high')
    // Official CVSS 4.0 score: 9.3 (Critical)
    expect(
      severityFromCvssVector('CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N'),
    ).toBe('critical')
    // Official CVSS 4.0 score: 6.9 (Medium)
    expect(
      severityFromCvssVector('CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:L/VA:L/SC:N/SI:N/SA:N'),
    ).toBe('medium')
    // Official CVSS 4.0 score: 2.3 (Low)
    expect(
      severityFromCvssVector('CVSS:4.0/AV:P/AC:H/AT:P/PR:H/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N'),
    ).toBe('low')
  })

  it('scores CVSS v3.0, v3.1, numeric scores, and rejects invalid vectors safely', () => {
    expect(severityFromCvssVector('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toBe('critical')
    expect(severityFromCvssVector('CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N')).toBe('high')
    expect(severityFromCvssVector('5.3')).toBe('medium')
    expect(severityFromCvssVector('CVSS:4.0/INVALID')).toBe('unknown')
    expect(
      resolveSeverityFromEntries([
        { type: 'CVSS_V3', score: 'CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N' },
        {
          type: 'CVSS_V4',
          score: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N',
        },
      ]),
    ).toBe('high')
  })
})

describe('queryOsvVulnerabilities Packagist case-insensitive affected severity', () => {
  it('matches mixed-case Packagist affected[].package.name when resolving affected[].severity', async () => {
    const fetchImpl: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === 'https://api.osv.dev/v1/querybatch') {
        return new Response(JSON.stringify({ results: [{ vulns: [{ id: 'GHSA-php-case-1' }] }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url === 'https://api.osv.dev/v1/vulns/GHSA-php-case-1') {
        return new Response(
          JSON.stringify({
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
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('Not found', { status: 404 })
    }

    const vulns = await queryOsvVulnerabilities(
      [{ name: 'symfony/http-kernel', version: '6.4.0', ecosystem: 'Packagist' }],
      fetchImpl,
    )
    expect(vulns).toHaveLength(1)
    expect(vulns[0].severity).toBe('high')
  })
})

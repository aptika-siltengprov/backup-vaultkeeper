import { describe, it, expect, vi } from 'vitest'
import { fetchGoLatestVersion, fetchPackagistLatestVersion } from './registry-client.js'

describe('Registry outbound package-name validation', () => {
  it('rejects malformed or traversal Go module paths before calling fetch', async () => {
    const fetchSpy = vi.fn<typeof fetch>()
    const invalidPaths = [
      '',
      '../secret/mod',
      'github.com/org/../evil',
      'github.com/org/mod?token=1',
      'github.com/org/mod#frag',
      '/leading/slash',
      'github.com//double',
      'github.com/org/mod%2f..',
      'github.com/org/mod with spaces',
      'github.com/org/mod\nheader',
    ]

    for (const modPath of invalidPaths) {
      const result = await fetchGoLatestVersion(modPath, '1.0.0', fetchSpy)
      expect(result).toBeNull()
    }

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('allows valid Go module paths and encodes uppercase letters', async () => {
    const fetchSpy = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ Version: 'v1.2.3' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )

    const result = await fetchGoLatestVersion('github.com/Azure/go-autorest', '1.0.0', fetchSpy)
    expect(result).toBe('1.2.3')
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://proxy.golang.org/github.com/!azure/go-autorest/@latest',
      expect.anything(),
    )
  })

  it('rejects malformed or traversal Packagist package names before calling fetch', async () => {
    const fetchSpy = vi.fn<typeof fetch>()
    const invalidNames = [
      '',
      'monolog',
      'vendor/../evil',
      'a/b/c',
      'vendor/pkg?foo=bar',
      'vendor/pkg#frag',
      'vendor/pkg%2f..',
      '/vendor/pkg',
      'vendor/pkg/',
      'vendor/pkg with space',
      'vendor/pkg\x00evil',
    ]

    for (const pkgName of invalidNames) {
      const result = await fetchPackagistLatestVersion(pkgName, '1.0.0', fetchSpy)
      expect(result).toBeNull()
    }

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('lowercases valid Packagist package names when building outbound /p2/ URL', async () => {
    const fetchSpy = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({ packages: { 'laravel/framework': [{ version: 'v11.0.0' }] } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )

    const result = await fetchPackagistLatestVersion('Laravel/Framework', '10.0.0', fetchSpy)
    expect(result).toBe('11.0.0')
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://repo.packagist.org/p2/laravel/framework.json',
      expect.anything(),
    )
  })
})

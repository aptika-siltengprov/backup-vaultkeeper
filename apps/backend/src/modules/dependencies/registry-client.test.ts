import { describe, it, expect, vi } from 'vitest'
import {
  DEFAULT_REGISTRY_CONCURRENCY,
  MAX_REGISTRY_RESPONSE_BYTES,
  fetchLatestVersionsForPackages,
} from './registry-client.js'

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
      const result = await fetchLatestVersionsForPackages(
        [{ name: modPath, currentVersion: '1.0.0' }],
        fetchSpy,
        'go',
      )
      expect(result.get(`${modPath}@1.0.0`)).toBeNull()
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

    const result = await fetchLatestVersionsForPackages(
      [{ name: 'github.com/Azure/go-autorest', currentVersion: '1.0.0' }],
      fetchSpy,
      'go',
    )
    expect(result.get('github.com/Azure/go-autorest@1.0.0')).toBe('1.2.3')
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
      const result = await fetchLatestVersionsForPackages(
        [{ name: pkgName, currentVersion: '1.0.0' }],
        fetchSpy,
        'php',
      )
      expect(result.get(`${pkgName}@1.0.0`)).toBeNull()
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

    const result = await fetchLatestVersionsForPackages(
      [{ name: 'Laravel/Framework', currentVersion: '10.0.0' }],
      fetchSpy,
      'php',
    )
    expect(result.get('Laravel/Framework@10.0.0')).toBe('11.0.0')
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://repo.packagist.org/p2/laravel/framework.json',
      expect.anything(),
    )
  })
})

describe('Registry OOM prevention and abort handling', () => {
  it('requests npm abbreviated metadata via Accept: application/vnd.npm.install-v1+json', async () => {
    const fetchSpy = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ 'dist-tags': { latest: '2.0.0' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/vnd.npm.install-v1+json' },
        }),
    )

    const result = await fetchLatestVersionsForPackages(
      [{ name: 'lodash', currentVersion: '1.0.0' }],
      fetchSpy,
      'node',
    )
    expect(result.get('lodash@1.0.0')).toBe('2.0.0')
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://registry.npmjs.org/lodash',
      expect.objectContaining({
        headers: { Accept: 'application/vnd.npm.install-v1+json' },
      }),
    )
  })

  it('defaults registry lookup concurrency to 3', async () => {
    expect(DEFAULT_REGISTRY_CONCURRENCY).toBe(3)
    let inFlight = 0
    let maxInFlight = 0

    const fetchSpy = vi.fn<typeof fetch>(async () => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 15))
      inFlight -= 1
      return new Response(JSON.stringify({ 'dist-tags': { latest: '1.0.0' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    const packages = Array.from({ length: 8 }, (_, idx) => ({
      name: `pkg-${idx}`,
      currentVersion: '1.0.0',
    }))

    await fetchLatestVersionsForPackages(packages, fetchSpy, 'node')
    expect(maxInFlight).toBeLessThanOrEqual(3)
    expect(maxInFlight).toBeGreaterThan(1)
  })

  it('rejects oversized registry responses by Content-Length and by streamed body bytes', async () => {
    const contentLengthFetch = vi.fn<typeof fetch>(
      async () =>
        new Response('{}', {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': String(MAX_REGISTRY_RESPONSE_BYTES + 1),
          },
        }),
    )
    await expect(
      fetchLatestVersionsForPackages(
        [{ name: 'huge-pkg', currentVersion: '1.0.0' }],
        contentLengthFetch,
        'node',
      ),
    ).rejects.toThrow(/registry outage/i)

    const oversizedChunk = new Uint8Array(MAX_REGISTRY_RESPONSE_BYTES + 64)
    const streamingFetch = vi.fn<typeof fetch>(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(oversizedChunk)
          controller.close()
        },
      })
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    await expect(
      fetchLatestVersionsForPackages(
        [{ name: 'stream-huge', currentVersion: '1.0.0' }],
        streamingFetch,
        'node',
      ),
    ).rejects.toThrow(/registry outage/i)
  })

  it('aborts immediately without reporting a registry outage when signal aborts', async () => {
    const preAborted = new AbortController()
    preAborted.abort(new Error('already aborted'))
    const neverCalledFetch = vi.fn<typeof fetch>()

    await expect(
      fetchLatestVersionsForPackages(
        [{ name: 'lodash', currentVersion: '1.0.0' }],
        neverCalledFetch,
        'node',
        preAborted.signal,
      ),
    ).rejects.toThrow('already aborted')
    expect(neverCalledFetch).not.toHaveBeenCalled()

    const midFlight = new AbortController()
    const abortingFetch = vi.fn<typeof fetch>(async (_input, init) => {
      midFlight.abort(new Error('shutdown abort'))
      init?.signal?.throwIfAborted()
      return new Response('{}', { status: 200 })
    })

    await expect(
      fetchLatestVersionsForPackages(
        [{ name: 'lodash', currentVersion: '1.0.0' }],
        abortingFetch,
        'node',
        midFlight.signal,
      ),
    ).rejects.toThrow('shutdown abort')
  })
})

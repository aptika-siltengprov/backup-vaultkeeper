export function isTransientHttpStatus(status: number): boolean {
  return status === 429 || status >= 500
}

export function createRequestSignal(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
}

export async function readResponseTextWithLimit(
  res: Response,
  maxBytes: number,
  label: string,
): Promise<string> {
  const contentLengthHeader = res.headers.get('content-length')
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await res.body?.cancel().catch(() => undefined)
      throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes)`)
    }
  }

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let totalBytes = 0

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined)
          throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes)`)
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }

    return Buffer.concat(chunks, totalBytes).toString('utf8')
  }

  const text = await res.text()
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new Error(`${label} exceeds maximum allowed size (${maxBytes} bytes)`)
  }
  return text
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
  signal?: AbortSignal,
): Promise<R[]> {
  signal?.throwIfAborted()
  const results = new Array<R>(items.length)
  let nextIndex = 0

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      signal?.throwIfAborted()
      const idx = nextIndex++
      results[idx] = await worker(items[idx])
    }
  })

  await Promise.all(runners)
  return results
}

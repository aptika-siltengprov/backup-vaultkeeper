export function getS3ErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const record = err as { name?: unknown; Code?: unknown }
  if (typeof record.name === 'string') return record.name
  if (typeof record.Code === 'string') return record.Code
  return undefined
}

export function isS3NotFoundError(err: unknown): boolean {
  const code = getS3ErrorCode(err)
  if (code === 'NotFound' || code === 'NoSuchKey') return true
  if (err && typeof err === 'object') {
    const meta = (err as { $metadata?: { httpStatusCode?: unknown } }).$metadata
    if (meta?.httpStatusCode === 404) return true
  }
  return false
}

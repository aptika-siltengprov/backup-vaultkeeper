/**
 * Normalizes an S3 key prefix by trimming whitespace and stripping leading/trailing slashes.
 * Returns null when the normalized prefix is empty.
 */
export function normalizeS3Path(s3Path: string | null | undefined): string | null {
  if (s3Path == null) {
    return null
  }
  const normalized = s3Path.trim().replace(/^\/+|\/+$/g, '')
  return normalized.length > 0 ? normalized : null
}

/** Joins an optional Storage Target s3_path prefix with a job-relative file path. */
export function buildS3ObjectKey(
  s3Path: string | null | undefined,
  relativeFilePath: string,
): string {
  const basePath = normalizeS3Path(s3Path)
  return basePath ? `${basePath}/${relativeFilePath}` : relativeFilePath
}

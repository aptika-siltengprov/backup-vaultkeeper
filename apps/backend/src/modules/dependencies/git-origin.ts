import { AppError } from '../../utils/app-error.js'
import { hasControlChars } from './dependencies.schemas.js'

/**
 * Extracts the canonical `https://` origin from a URL string, or returns `null`
 * if the value is missing, malformed, or does not use the `https:` scheme.
 */
export function parseHttpsOrigin(repoUrl: string | null | undefined): string | null {
  if (!repoUrl) return null
  try {
    const parsed = new URL(repoUrl.trim())
    if (parsed.protocol !== 'https:') return null
    return parsed.origin
  } catch {
    return null
  }
}

/**
 * Normalizes a Git Credential `allowed_origin` input (bare hostname or HTTPS origin)
 * into a canonical `https://` origin string. Throws `AppError(400)` on invalid input.
 */
export function normalizeGitCredentialOrigin(raw: string): string {
  if (hasControlChars(raw)) {
    throw new AppError('Allowed origin must not contain control characters', 400)
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new AppError('Allowed origin is required', 400)
  }
  if (trimmed.includes('\\')) {
    throw new AppError('Allowed origin must not contain backslashes', 400)
  }
  if (trimmed.includes('@')) {
    throw new AppError('Allowed origin must not contain embedded credentials', 400)
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
  let parsed: URL
  try {
    parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`)
  } catch {
    throw new AppError(
      'Allowed origin must be a valid HTTPS origin or hostname (e.g. github.com or https://git.internal:8443)',
      400,
    )
  }

  if (parsed.protocol !== 'https:') {
    throw new AppError('Allowed origin must use the https:// scheme', 400)
  }
  if (parsed.username || parsed.password) {
    throw new AppError('Allowed origin must not contain embedded credentials', 400)
  }
  if (parsed.pathname && parsed.pathname !== '/') {
    throw new AppError('Allowed origin must not contain a path', 400)
  }
  if (parsed.search || parsed.hash) {
    throw new AppError('Allowed origin must not contain query parameters or fragments', 400)
  }
  if (!parsed.hostname) {
    throw new AppError('Allowed origin must include a valid hostname', 400)
  }

  return parsed.origin
}

/**
 * Verifies that `repoUrl` is a valid `https://` URL whose canonical origin matches
 * `allowedOrigin`. Returns the matched origin string, or throws `AppError(400)`.
 */
export function assertGitCredentialMatchesRepoUrl(
  repoUrl: string,
  allowedOrigin: string | null | undefined,
): string {
  const origin = parseHttpsOrigin(repoUrl)
  if (!origin) {
    let parsed: URL
    try {
      parsed = new URL(repoUrl.trim())
    } catch {
      throw new AppError(
        'Repository URL must be a valid HTTPS URL when using a Git credential',
        400,
      )
    }
    if (parsed.protocol !== 'https:') {
      throw new AppError(
        'Git credentials can only be used with https:// repository URLs (plaintext http:// is rejected)',
        400,
      )
    }
    throw new AppError('Repository URL must be a valid HTTPS URL when using a Git credential', 400)
  }

  if (!allowedOrigin) {
    throw new AppError(
      'Git credential has no allowed_origin configured. Edit the credential to set its HTTPS allowed_origin before using it.',
      400,
    )
  }

  if (origin !== allowedOrigin) {
    throw new AppError(
      `Repository origin ${origin} does not match Git credential allowed_origin ${allowedOrigin}`,
      400,
    )
  }

  return origin
}

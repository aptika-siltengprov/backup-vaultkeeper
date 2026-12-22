import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { config } from '../../config/index.js'
import { validateUrlNotSSRF } from '../../platform/index.js'
import { AppError } from '../../utils/app-error.js'
import { safeJoin } from '../../utils/path-validator.js'
import { assertGitCredentialMatchesRepoUrl } from './git-credentials.schemas.js'
import { hasControlChars, type DependencyEcosystem } from './dependencies.schemas.js'
import { isOutsideRoot } from './safe-file-read.js'

const execFileAsync = promisify(execFile)
const GIT_TIMEOUT_MS = 60_000
const GIT_MAX_BUFFER = 4 * 1024 * 1024

export interface GitSourceCredentials {
  username: string | null
  allowedOrigin: string | null
  token: string
}

export interface GitSourceFetchRequest {
  repoUrl: string
  branch: string | null
  subpath: string | null
  ecosystem: DependencyEcosystem
  credentials?: GitSourceCredentials | null
  ssrfEnabled?: boolean
  signal?: AbortSignal
}

export interface GitSourceFetchResult {
  directory: string
  rootDir?: string
  commitSha: string
  cleanup: () => void
}

export type GitSourceFetcher = (request: GitSourceFetchRequest) => Promise<GitSourceFetchResult>

const ECOSYSTEM_MANIFEST_FILES: Record<DependencyEcosystem, string[]> = {
  node: ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'],
  go: ['go.mod', 'go.sum'],
  php: ['composer.json', 'composer.lock'],
}

export const TEMP_GIT_DIR_PREFIX = 'meeatwork-dep-git-'

export interface CleanupStaleGitTempDirsOptions {
  nowMs?: number
  staleTimeoutMs?: number
  tempDir?: string
}

export function cleanupStaleGitTempDirs(options: CleanupStaleGitTempDirsOptions = {}): number {
  const nowMs = options.nowMs ?? Date.now()
  const staleTimeoutMs = options.staleTimeoutMs ?? 15 * 60 * 1000
  const tempDir = options.tempDir ?? os.tmpdir()

  let removedTempDirs = 0
  try {
    const entries = fs.readdirSync(tempDir, { withFileTypes: true })
    const cutoffMs = nowMs - staleTimeoutMs
    for (const entry of entries) {
      if (!entry.isDirectory() || !entry.name.startsWith(TEMP_GIT_DIR_PREFIX)) {
        continue
      }
      const fullPath = path.join(tempDir, entry.name)
      try {
        const stat = fs.statSync(fullPath)
        if (stat.mtimeMs < cutoffMs) {
          fs.rmSync(fullPath, { recursive: true, force: true })
          removedTempDirs += 1
        }
      } catch {
        // Ignore entries removed concurrently or inaccessible
      }
    }
  } catch {
    // Ignore unreadable temp directory
  }

  return removedTempDirs
}

export function validateGitRepoUrl(rawUrl: string): string {
  if (hasControlChars(rawUrl)) {
    throw new AppError('Repository URL must not contain control characters', 400)
  }
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('-')) {
    throw new AppError('Repository URL must be a valid HTTP or HTTPS URL', 400)
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new AppError('Repository URL must be a valid HTTP or HTTPS URL', 400)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError('Repository URL must use http or https protocol', 400)
  }

  if (parsed.username || parsed.password) {
    throw new AppError(
      'Repository URL must not embed credentials; select a Git Credential instead',
      400,
    )
  }

  return trimmed
}

export function validateGitBranch(branch: string | null | undefined): string | null {
  if (!branch) return null
  if (hasControlChars(branch)) {
    throw new AppError(
      'Branch name must be a valid Git ref without leading "-", whitespace, or control characters',
      400,
    )
  }
  const trimmed = branch.trim()
  if (!trimmed) return null

  if (
    trimmed.startsWith('-') ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.endsWith('.') ||
    trimmed.endsWith('.lock') ||
    trimmed.includes('..') ||
    trimmed.includes('@{') ||
    trimmed.includes('\\') ||
    /\s/.test(trimmed)
  ) {
    throw new AppError(
      'Branch name must be a valid Git ref without leading "-", whitespace, or control characters',
      400,
    )
  }

  return trimmed
}

export function validateGitSubpath(subpath: string | null | undefined): string | null {
  if (!subpath) return null
  if (hasControlChars(subpath)) {
    throw new AppError('Subpath must not contain control characters', 400)
  }
  const trimmed = subpath.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('/') || path.isAbsolute(trimmed)) {
    throw new AppError('Subpath must be a relative path within the repository', 400)
  }

  if (/[*?[\]!]/.test(trimmed)) {
    throw new AppError('Subpath must not contain glob characters (*, ?, [, ], !)', 400)
  }

  const normalized = path.posix.normalize(trimmed.replaceAll('\\', '/')).replace(/\/+$/, '')
  if (!normalized || normalized === '.') return null
  if (normalized === '..' || normalized.startsWith('../')) {
    throw new AppError('Subpath must not escape the repository root', 400)
  }

  return normalized
}

const NODE_ROOT_LOCKFILES = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']

export function getSparseCheckoutPatterns(
  ecosystem: DependencyEcosystem,
  subpath: string | null | undefined,
): string[] {
  const cleanSubpath = validateGitSubpath(subpath)
  const files = ECOSYSTEM_MANIFEST_FILES[ecosystem]
  const patterns = files.map((file) => (cleanSubpath ? `/${cleanSubpath}/${file}` : `/${file}`))
  if (ecosystem === 'node' && cleanSubpath) {
    patterns.push(...NODE_ROOT_LOCKFILES.map((file) => `/${file}`))
  }
  return patterns
}

export async function validateGitRepoUrlNotSSRF(
  repoUrl: string,
  ssrfEnabled: boolean = config.ssrfGuardEnabled,
): Promise<void> {
  const validatedUrl = validateGitRepoUrl(repoUrl)
  try {
    await validateUrlNotSSRF(validatedUrl, {
      enabled: ssrfEnabled,
      label: 'Repository URL',
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Repository URL blocked by SSRF guard'
    throw new AppError(message, 400)
  }
}

const ALLOWED_GIT_ENV_KEYS = [
  'PATH',
  'TMPDIR',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'all_proxy',
  'no_proxy',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'GIT_SSL_CAINFO',
  'GIT_SSL_CAPATH',
  'NODE_EXTRA_CA_CERTS',
] as const

const GIT_SAFETY_ARGS = ['-c', 'core.symlinks=false', '-c', 'http.followRedirects=false']

export function buildGitEnv(
  repoUrl: string,
  credentials?: GitSourceCredentials | null,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    GIT_ALLOW_PROTOCOL: 'http:https',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: 'echo',
    LC_ALL: 'C',
  }

  for (const key of ALLOWED_GIT_ENV_KEYS) {
    const value = process.env[key]
    if (value !== undefined) {
      env[key] = value
    }
  }

  if (credentials?.token) {
    assertGitCredentialMatchesRepoUrl(repoUrl, credentials.allowedOrigin)
    const origin = new URL(repoUrl).origin
    const username = credentials.username?.trim() || 'x-access-token'
    const encoded = Buffer.from(`${username}:${credentials.token}`, 'utf8').toString('base64')
    env.GIT_CONFIG_COUNT = '1'
    env.GIT_CONFIG_KEY_0 = `http.${origin}.extraHeader`
    env.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${encoded}`
  }

  return env
}

function sanitizeGitError(message: string, credentials?: GitSourceCredentials | null): string {
  let sanitized = message
  if (credentials?.token) {
    sanitized = sanitized.replaceAll(credentials.token, '[REDACTED]')
    const username = credentials.username?.trim() || 'x-access-token'
    const encoded = Buffer.from(`${username}:${credentials.token}`, 'utf8').toString('base64')
    sanitized = sanitized.replaceAll(encoded, '[REDACTED]')
  }
  sanitized = sanitized.replace(/Authorization:\s*Basic\s+\S+/gi, 'Authorization: Basic [REDACTED]')
  return sanitized
}

async function runGit(
  args: string[],
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal,
): Promise<string> {
  const { stdout } = await execFileAsync('git', [...GIT_SAFETY_ARGS, ...args], {
    env,
    signal,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER,
    windowsHide: true,
  })
  return stdout.trim()
}

export async function fetchGitSource(
  request: GitSourceFetchRequest,
): Promise<GitSourceFetchResult> {
  const repoUrl = validateGitRepoUrl(request.repoUrl)
  await validateGitRepoUrlNotSSRF(repoUrl, request.ssrfEnabled ?? config.ssrfGuardEnabled)
  const cleanSubpath = validateGitSubpath(request.subpath)
  const branch = validateGitBranch(request.branch)
  const patterns = getSparseCheckoutPatterns(request.ecosystem, cleanSubpath)

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), TEMP_GIT_DIR_PREFIX))
  const repoDir = path.join(tempDir, 'repo')
  const cleanup = () => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }

  const env = buildGitEnv(repoUrl, request.credentials)

  try {
    const cloneArgs = ['clone', '--depth=1', '--filter=blob:none', '--no-checkout']
    if (branch) {
      cloneArgs.push(`--branch=${branch}`)
    }
    cloneArgs.push('--', repoUrl, repoDir)

    await runGit(cloneArgs, env, request.signal)
    await runGit(
      ['-C', repoDir, 'sparse-checkout', 'set', '--no-cone', ...patterns],
      env,
      request.signal,
    )
    await runGit(['-C', repoDir, 'checkout'], env, request.signal)
    const commitSha = await runGit(['-C', repoDir, 'rev-parse', 'HEAD'], env, request.signal)

    const directory = cleanSubpath ? safeJoin(repoDir, cleanSubpath) : repoDir
    const realRepoDir = fs.realpathSync(repoDir)
    if (cleanSubpath && fs.existsSync(directory)) {
      const realTargetDir = fs.realpathSync(directory)
      if (isOutsideRoot(realRepoDir, realTargetDir)) {
        throw new Error('Subpath resolves via symlink outside the repository root')
      }
      return { directory: realTargetDir, rootDir: realRepoDir, commitSha, cleanup }
    }
    return { directory, rootDir: realRepoDir, commitSha, cleanup }
  } catch (err) {
    cleanup()
    const rawMsg =
      err instanceof Error ? err.message : 'Failed to fetch Git repository for dependency scan'
    // Intentionally omit raw cause to avoid leaking credentials/headers from git stderr
    // eslint-disable-next-line preserve-caught-error
    throw new Error(sanitizeGitError(rawMsg, request.credentials))
  }
}

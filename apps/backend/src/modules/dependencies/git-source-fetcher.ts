import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { config } from '../../config/index.js'
import { validateUrlNotSSRF } from '../../platform/index.js'
import { AppError } from '../../utils/app-error.js'
import { safeJoin } from '../../utils/path-validator.js'
import type { DependencyEcosystem } from './dependencies.schemas.js'

const execFileAsync = promisify(execFile)
const GIT_TIMEOUT_MS = 60_000
const GIT_MAX_BUFFER = 4 * 1024 * 1024

export interface GitSourceCredentials {
  username: string | null
  token: string
}

export interface GitSourceFetchRequest {
  repoUrl: string
  branch: string | null
  subpath: string | null
  ecosystem: DependencyEcosystem
  credentials?: GitSourceCredentials | null
  ssrfEnabled?: boolean
}

export interface GitSourceFetchResult {
  directory: string
  commitSha: string
  cleanup: () => void
}

export type GitSourceFetcher = (request: GitSourceFetchRequest) => Promise<GitSourceFetchResult>

const ECOSYSTEM_MANIFEST_FILES: Record<DependencyEcosystem, string[]> = {
  node: ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'],
  go: ['go.mod', 'go.sum'],
  php: ['composer.json', 'composer.lock'],
}

export function validateGitRepoUrl(rawUrl: string): string {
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

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

export function validateGitBranch(branch: string | null | undefined): string | null {
  if (!branch) return null
  const trimmed = branch.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('-') || hasControlChars(trimmed)) {
    throw new AppError('Branch name must not start with "-" or contain control characters', 400)
  }

  return trimmed
}

export function validateGitSubpath(subpath: string | null | undefined): string | null {
  if (!subpath) return null
  const trimmed = subpath.trim()
  if (!trimmed) return null

  if (trimmed.includes('\0') || trimmed.startsWith('/') || path.isAbsolute(trimmed)) {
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

export function getSparseCheckoutPatterns(
  ecosystem: DependencyEcosystem,
  subpath: string | null | undefined,
): string[] {
  const cleanSubpath = validateGitSubpath(subpath)
  const files = ECOSYSTEM_MANIFEST_FILES[ecosystem]
  return files.map((file) => (cleanSubpath ? `/${cleanSubpath}/${file}` : `/${file}`))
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

function buildGitEnv(
  repoUrl: string,
  credentials?: GitSourceCredentials | null,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: 'echo',
    LC_ALL: 'C',
  }

  if (credentials?.token) {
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

async function runGit(args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    env,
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

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeatwork-dep-git-'))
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

    await runGit(cloneArgs, env)
    await runGit(['-C', repoDir, 'sparse-checkout', 'set', '--no-cone', ...patterns], env)
    await runGit(['-C', repoDir, 'checkout'], env)
    const commitSha = await runGit(['-C', repoDir, 'rev-parse', 'HEAD'], env)

    const directory = cleanSubpath ? safeJoin(repoDir, cleanSubpath) : repoDir
    return { directory, commitSha, cleanup }
  } catch (err) {
    cleanup()
    const rawMsg =
      err instanceof Error ? err.message : 'Failed to fetch Git repository for dependency scan'
    // Intentionally omit raw cause to avoid leaking credentials/headers from git stderr
    // eslint-disable-next-line preserve-caught-error
    throw new Error(sanitizeGitError(rawMsg, request.credentials))
  }
}

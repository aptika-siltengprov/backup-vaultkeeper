import { describe, it, expect, afterEach } from 'vitest'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import {
  buildGitEnv,
  fetchGitSource,
  validateGitBranch,
  validateGitRepoUrl,
  validateGitSubpath,
} from './git-source-fetcher.js'
import { readRegularFileWithinRoot, tryReadRegularFileWithinRoot } from './safe-file-read.js'

const tempDirs: string[] = []
const servers: http.Server[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function createBareRepoWithSymlink(): { bareDir: string; secretFile: string } {
  const root = makeTempDir('meeatwork-git-sec-')
  const workDir = path.join(root, 'work')
  const bareDir = path.join(root, 'repo.git')
  const secretFile = path.join(root, 'secret.txt')
  fs.writeFileSync(secretFile, 'TOP_SECRET_VALUE\n')

  fs.mkdirSync(workDir, { recursive: true })
  execFileSync('git', ['init', '-b', 'main'], { cwd: workDir })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: workDir })
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: workDir })

  fs.writeFileSync(path.join(workDir, 'README.md'), 'hello\n')
  fs.symlinkSync(secretFile, path.join(workDir, 'package.json'))
  execFileSync('git', ['add', '.'], { cwd: workDir })
  execFileSync('git', ['commit', '-m', 'add symlink manifest'], { cwd: workDir })

  execFileSync('git', ['clone', '--bare', workDir, bareDir])
  execFileSync('git', ['config', 'uploadpack.allowfilter', 'true'], { cwd: bareDir })
  execFileSync('git', ['config', 'uploadpack.allowanysha1inwant', 'true'], { cwd: bareDir })
  execFileSync('git', ['config', 'http.uploadpack', 'true'], { cwd: bareDir })
  return { bareDir, secretFile }
}

function startSmartGitServer(bareDir: string): Promise<{ url: string }> {
  const projectRoot = path.dirname(bareDir)
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const parsed = new URL(req.url ?? '/', 'http://127.0.0.1')
      const cgi = spawn('git', ['http-backend'], {
        env: {
          PATH: process.env.PATH,
          GIT_PROJECT_ROOT: projectRoot,
          GIT_HTTP_EXPORT_ALL: '1',
          REQUEST_METHOD: req.method ?? 'GET',
          PATH_INFO: parsed.pathname,
          QUERY_STRING: parsed.search.slice(1),
          CONTENT_TYPE: req.headers['content-type'] ?? '',
          CONTENT_LENGTH: req.headers['content-length'] ?? '',
          HTTP_GIT_PROTOCOL: String(req.headers['git-protocol'] ?? ''),
          REMOTE_ADDR: '127.0.0.1',
        },
      })

      req.pipe(cgi.stdin)

      let headerDone = false
      let buffer = Buffer.alloc(0)
      cgi.stdout.on('data', (chunk: Buffer) => {
        if (headerDone) {
          res.write(chunk)
          return
        }
        buffer = Buffer.concat([buffer, chunk])
        const sep = buffer.indexOf('\r\n\r\n')
        if (sep !== -1) {
          headerDone = true
          const headerText = buffer.subarray(0, sep).toString('utf8')
          for (const line of headerText.split('\r\n')) {
            const colon = line.indexOf(':')
            if (colon === -1) continue
            const key = line.slice(0, colon).trim()
            const val = line.slice(colon + 1).trim()
            if (key.toLowerCase() === 'status') {
              res.statusCode = parseInt(val, 10) || 200
            } else {
              res.setHeader(key, val)
            }
          }
          res.write(buffer.subarray(sep + 4))
          buffer = Buffer.alloc(0)
        }
      })
      cgi.on('close', () => {
        res.end()
      })
    })
    servers.push(server)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP address')
      resolve({ url: `http://127.0.0.1:${addr.port}/repo.git` })
    })
  })
}

function startRedirectServer(): Promise<{ url: string; targetHit: () => boolean }> {
  let hit = false
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0]
      if (reqPath.startsWith('/internal-target')) {
        hit = true
        res.statusCode = 200
        res.end('secret')
        return
      }
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        res.statusCode = 500
        res.end()
        return
      }
      res.statusCode = 302
      res.setHeader('Location', `http://127.0.0.1:${addr.port}/internal-target`)
      res.end()
    })
    servers.push(server)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP address')
      resolve({
        url: `http://127.0.0.1:${addr.port}/repo.git`,
        targetHit: () => hit,
      })
    })
  })
}

function startHangingServer(): Promise<{ url: string }> {
  return new Promise((resolve) => {
    const server = http.createServer(() => {
      // Intentionally never respond so AbortSignal terminates git
    })
    servers.push(server)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP address')
      resolve({ url: `http://127.0.0.1:${addr.port}/repo.git` })
    })
  })
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections?.()
          server.close(() => resolve())
        }),
    ),
  )
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('Git source fetcher hardening (real git integration)', () => {
  it('refuses HTTP redirects via -c http.followRedirects=false', async () => {
    const { url, targetHit } = await startRedirectServer()

    await expect(
      fetchGitSource({
        repoUrl: url,
        branch: null,
        subpath: null,
        ecosystem: 'node',
        ssrfEnabled: false,
      }),
    ).rejects.toThrow()

    expect(targetHit()).toBe(false)
  })

  it('does not materialize symlinks when core.symlinks=false and blocks reading them', async () => {
    const { bareDir } = createBareRepoWithSymlink()
    const { url } = await startSmartGitServer(bareDir)

    const result = await fetchGitSource({
      repoUrl: url,
      branch: 'main',
      subpath: null,
      ecosystem: 'node',
      ssrfEnabled: false,
    })
    try {
      const manifestPath = path.join(result.directory, 'package.json')
      if (fs.existsSync(manifestPath)) {
        const lstat = fs.lstatSync(manifestPath)
        expect(lstat.isSymbolicLink()).toBe(false)
        expect(fs.readFileSync(manifestPath, 'utf8')).not.toContain('TOP_SECRET_VALUE')
      }
    } finally {
      result.cleanup()
    }
  })

  it('terminates an in-flight git clone promptly when AbortSignal fires', async () => {
    const { url } = await startHangingServer()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 150)

    try {
      await expect(
        fetchGitSource({
          repoUrl: url,
          branch: null,
          subpath: null,
          ecosystem: 'node',
          ssrfEnabled: false,
          signal: controller.signal,
        }),
      ).rejects.toThrow(/abort/i)
    } finally {
      clearTimeout(timer)
    }
  })

  it('builds a minimal allowlisted git environment without ambient secrets', () => {
    const prevSecret = process.env.SUPER_SECRET_APP_KEY
    process.env.SUPER_SECRET_APP_KEY = 'must-not-leak'
    try {
      const env = buildGitEnv('https://github.com/org/repo.git')
      expect(env.SUPER_SECRET_APP_KEY).toBeUndefined()
      expect(env.BETTER_AUTH_SECRET).toBeUndefined()
      expect(env.GIT_ALLOW_PROTOCOL).toBe('http:https')
      expect(env.GIT_CONFIG_NOSYSTEM).toBe('1')
      expect(env.GIT_CONFIG_GLOBAL).toBe('/dev/null')
      expect(env.GIT_TERMINAL_PROMPT).toBe('0')
      expect(env.GIT_ASKPASS).toBe('echo')
      expect(env.LC_ALL).toBe('C')
    } finally {
      if (prevSecret === undefined) {
        delete process.env.SUPER_SECRET_APP_KEY
      } else {
        process.env.SUPER_SECRET_APP_KEY = prevSecret
      }
    }
  })

  it('rejects ASCII control characters in repoUrl, subpath, and branch', () => {
    expect(() => validateGitRepoUrl('https://github.com/org/repo\n.git')).toThrow()
    expect(() => validateGitRepoUrl('https://github.com/org/repo\0.git')).toThrow()
    expect(() => validateGitSubpath('apps/web\n')).toThrow()
    expect(() => validateGitSubpath('apps/\x1fweb')).toThrow()
    expect(() => validateGitBranch('main\n')).toThrow()
    expect(() => validateGitBranch('--upload-pack=evil')).toThrow()
  })
})

describe('shared regular-file reader (safe-file-read)', () => {
  it('reads regular files within rootDir and returns null on missing optional file', () => {
    const root = makeTempDir('meeatwork-safe-read-')
    const file = path.join(root, 'package.json')
    fs.writeFileSync(file, '{"name":"ok"}')

    expect(readRegularFileWithinRoot(root, file)).toBe('{"name":"ok"}')
    expect(tryReadRegularFileWithinRoot(root, path.join(root, 'missing.json'))).toBeNull()
  })

  it('rejects symlinks via O_NOFOLLOW and symlinked parent directories via realpath containment', () => {
    const root = makeTempDir('meeatwork-safe-read-root-')
    const outside = makeTempDir('meeatwork-safe-read-outside-')
    const secretFile = path.join(outside, 'secret.json')
    fs.writeFileSync(secretFile, '{"secret":true}')

    const directLink = path.join(root, 'package.json')
    fs.symlinkSync(secretFile, directLink)
    expect(() => readRegularFileWithinRoot(root, directLink)).toThrow(/symlink/i)

    const dirLink = path.join(root, 'nested')
    fs.symlinkSync(outside, dirLink)
    expect(() => readRegularFileWithinRoot(root, path.join(dirLink, 'secret.json'))).toThrow(
      /outside|symlink/i,
    )
  })

  it('rejects directories and files exceeding maxBytes', () => {
    const root = makeTempDir('meeatwork-safe-read-limits-')
    const subDir = path.join(root, 'dir')
    fs.mkdirSync(subDir)
    expect(() => readRegularFileWithinRoot(root, subDir)).toThrow(/regular file/i)

    const bigFile = path.join(root, 'big.json')
    fs.writeFileSync(bigFile, 'x'.repeat(2048))
    expect(() => readRegularFileWithinRoot(root, bigFile, { maxBytes: 1024 })).toThrow(
      /exceeds maximum/i,
    )
  })
})

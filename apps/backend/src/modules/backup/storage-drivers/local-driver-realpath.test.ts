import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { LocalStorageDriver } from './local-driver.js'
import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'

describe('LocalStorageDriver realpath symlink-escape protection', () => {
  let rootDir: string
  let baseDir: string
  let outsideDir: string
  let driver: LocalStorageDriver

  beforeEach(() => {
    rootDir = mkdtempSync(join(tmpdir(), 'local-driver-realpath-'))
    baseDir = join(rootDir, 'base')
    outsideDir = join(rootDir, 'outside')
    mkdirSync(baseDir, { recursive: true })
    mkdirSync(outsideDir, { recursive: true })
    writeFileSync(join(outsideDir, 'secret.txt'), 'secret-data')
    writeFileSync(join(baseDir, 'normal.txt'), 'normal-data')

    const target = {
      id: 1,
      name: 'local-test',
      type: 'local',
      status: 'active',
      local_path: baseDir,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as StorageTargetResponse

    driver = new LocalStorageDriver(target)
  })

  afterEach(() => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  it('allows stat and openStream for normal files inside baseDir', async () => {
    const stats = await driver.stat('normal.txt')
    expect(stats.size).toBe(11)

    const { stream } = await driver.openStream('normal.txt')
    stream.on('error', () => {})
    stream.destroy()
  })

  it('rejects stat when file is a symlink escaping baseDir', async () => {
    symlinkSync(join(outsideDir, 'secret.txt'), join(baseDir, 'escape-file.txt'))

    await expect(driver.stat('escape-file.txt')).rejects.toThrow()
  })

  it('rejects openStream when file is inside a symlinked directory escaping baseDir', async () => {
    symlinkSync(outsideDir, join(baseDir, 'escape-dir'))

    await expect(driver.openStream('escape-dir/secret.txt')).rejects.toThrow()
  })
})

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { storeLogo, removeLogo, getLogoUploadDir } from './logo-store.js'

const testTmpDir = path.resolve(process.cwd(), 'data/test-logos')

describe('logo-store', () => {
  describe('storeLogo', () => {
    it('returns uploads/logos/ prefixed path for given filename', () => {
      const result = storeLogo('my-logo.png')
      expect(result).toBe('uploads/logos/my-logo.png')
    })
  })

  describe('getLogoUploadDir', () => {
    it('returns absolute path ending with uploads/logos', () => {
      const result = getLogoUploadDir()
      expect(result).toBe(path.resolve(process.cwd(), 'uploads/logos'))
    })
  })

  describe('removeLogo', () => {
    beforeAll(() => {
      if (!fs.existsSync(testTmpDir)) {
        fs.mkdirSync(testTmpDir, { recursive: true })
      }
    })

    afterAll(() => {
      if (fs.existsSync(testTmpDir)) {
        for (const file of fs.readdirSync(testTmpDir)) {
          fs.unlinkSync(path.join(testTmpDir, file))
        }
        fs.rmdirSync(testTmpDir)
      }
    })

    it('deletes file at the given relative path', () => {
      const relativePath = `data/test-logos/to-delete.png`
      const absolutePath = path.resolve(process.cwd(), relativePath)
      fs.writeFileSync(absolutePath, 'data')
      expect(fs.existsSync(absolutePath)).toBe(true)

      removeLogo(relativePath)

      expect(fs.existsSync(absolutePath)).toBe(false)
    })

    it('does not throw when file does not exist', () => {
      expect(() => removeLogo('data/test-logos/nonexistent.png')).not.toThrow()
    })
  })
})

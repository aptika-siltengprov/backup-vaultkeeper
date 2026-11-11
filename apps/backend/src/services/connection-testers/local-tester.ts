import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import type { TestResult } from './index.js'

export async function testLocalConnection(path: string | null): Promise<TestResult> {
  if (!path) {
    return { success: false, error: 'Local: path is required' }
  }

  let timeoutId: NodeJS.Timeout | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error('connection timeout'))
    }, 5000)
  })

  try {
    await Promise.race([access(path, constants.W_OK), timeoutPromise])
    return { success: true, message: `Connected to local path '${path}'` }
  } catch (err: unknown) {
    const error = err as NodeJS.ErrnoException
    if (error.code === 'ENOENT') {
      return { success: false, error: `Local: path '${path}' does not exist` }
    }
    if (error.code === 'EACCES') {
      return { success: false, error: `Local: path '${path}' is not writable` }
    }
    return { success: false, error: `Local: ${error.message || String(err)}` }
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
  }
}

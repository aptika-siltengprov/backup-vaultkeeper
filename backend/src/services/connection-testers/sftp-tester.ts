import type { StorageTargetResponse } from '../../types/index.js'
import type { TestResult } from './index.js'

export function testSftpConnection(_target: StorageTargetResponse): Promise<TestResult> {
  return Promise.resolve({ success: true, message: 'SFTP connection test placeholder' })
}

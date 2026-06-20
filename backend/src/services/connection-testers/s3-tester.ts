import type { StorageTargetResponse } from '../../types/index.js'
import type { TestResult } from './index.js'

export function testS3Connection(_target: StorageTargetResponse): Promise<TestResult> {
  return Promise.resolve({ success: true, message: 'S3 connection test placeholder' })
}

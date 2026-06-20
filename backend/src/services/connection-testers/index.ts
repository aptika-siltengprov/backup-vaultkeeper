import type { StorageTargetResponse } from '../../types/index.js'
import { testLocalConnection } from './local-tester.js'
import { testS3Connection } from './s3-tester.js'
import { testSftpConnection } from './sftp-tester.js'

export type TestResult = { success: true; message: string } | { success: false; error: string }

export async function testConnection(target: StorageTargetResponse): Promise<TestResult> {
  switch (target.type) {
    case 'local':
      return testLocalConnection(target.local_path)
    case 's3':
      return testS3Connection(target)
    case 'sftp':
      return testSftpConnection(target)
    default:
      return {
        success: false,
        error: `Unsupported target type: ${(target as unknown as { type: string }).type}`,
      }
  }
}

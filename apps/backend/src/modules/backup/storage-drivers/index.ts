import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'
import { AppError } from '../../../utils/app-error.js'
import { LocalStorageDriver } from './local-driver.js'
import { S3StorageDriver } from './s3-driver.js'
import { SftpStorageDriver } from './sftp-driver.js'
import type { StorageDriver, TestResult } from './types.js'

export * from './types.js'
export { LocalStorageDriver } from './local-driver.js'
export {
  S3StorageDriver,
  buildS3ObjectKey,
  normalizeEtag,
  normalizeS3Path,
  type PresignPutObjectOptions,
} from './s3-driver.js'
export { SftpStorageDriver } from './sftp-driver.js'

export function getStorageDriver(target: StorageTargetResponse): StorageDriver {
  switch (target.type) {
    case 'local':
      return new LocalStorageDriver(target)
    case 's3':
      return new S3StorageDriver(target)
    case 'sftp':
      return new SftpStorageDriver(target)
    default:
      throw new AppError(
        `Unsupported target type: ${(target as unknown as { type: string }).type}`,
        400,
      )
  }
}

export async function testConnection(target: StorageTargetResponse): Promise<TestResult> {
  try {
    const driver = getStorageDriver(target)
    return await driver.test()
  } catch (err: unknown) {
    return {
      success: false,
      error: `Storage target error: ${(err as Error).message || String(err)}`,
    }
  }
}

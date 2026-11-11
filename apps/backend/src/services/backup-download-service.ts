import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { PassThrough, type Readable } from 'node:stream'
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3'
import { NodeHttpHandler } from '@smithy/node-http-handler'
import { Client } from 'ssh2'
import type { ConnectConfig, SFTPWrapper } from 'ssh2'
import { getJobById } from './backup-jobs-service.js'
import { getStorageTargetWithSecrets } from './storage-targets-service.js'
import { AppError } from '../utils/app-error.js'
import type { StorageTargetResponse } from '../types/index.js'
import { safeJoin, validateRelativePath } from '../utils/path-validator.js'

export interface DownloadResult {
  stream: Readable
  fileName: string
  contentType: string
  contentLength?: number
}

export async function getBackupFileStream(jobId: string): Promise<DownloadResult> {
  const job = getJobById(jobId)
  if (!job) throw new AppError('Backup job not found', 404)
  if (!job.file_path) throw new AppError('No backup file recorded for this job', 404)

  validateRelativePath(job.file_path)

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  const fileName = job.file_name || `backup-${jobId}`

  switch (target.type) {
    case 'local': {
      const basePath = target.local_path!
      const resolvedPath = safeJoin(basePath, job.file_path)
      const stream = createReadStream(resolvedPath)
      return { stream, fileName, contentType: 'application/octet-stream' }
    }
    case 's3': {
      const basePath = target.s3_path || ''
      const key = basePath ? join(basePath, job.file_path) : job.file_path

      const client = new S3Client({
        endpoint: target.s3_endpoint!,
        region: target.s3_region || 'us-east-1',
        credentials: {
          accessKeyId: target.s3_access_key || '',
          secretAccessKey: target.s3_secret_key || '',
        },
        forcePathStyle: true,
        requestHandler: new NodeHttpHandler({
          connectionTimeout: 10000,
          socketTimeout: 30000,
        }),
      })

      const command = new GetObjectCommand({
        Bucket: target.s3_bucket!,
        Key: key,
      })

      const response = await client.send(command)
      const stream = response.Body as Readable

      return {
        stream,
        fileName,
        contentType: response.ContentType || 'application/octet-stream',
        contentLength: response.ContentLength ?? undefined,
      }
    }
    case 'sftp': {
      const basePath = target.sftp_path || ''
      const remotePath = basePath ? join(basePath, job.file_path) : job.file_path
      const stream = await createSftpReadStream(target, remotePath)
      return { stream, fileName, contentType: 'application/octet-stream' }
    }
    default:
      throw new AppError('Unsupported storage target type', 400)
  }
}

function createSftpReadStream(target: StorageTargetResponse, filePath: string): Promise<Readable> {
  return new Promise((resolve, reject) => {
    const client = new Client()
    const passThrough = new PassThrough()

    const connectConfig: ConnectConfig = {
      host: target.sftp_host!,
      port: target.sftp_port || 22,
      username: target.sftp_username!,
      readyTimeout: 10000,
      hostVerifier: () => true,
    }

    if (target.sftp_password) {
      connectConfig.password = target.sftp_password
    } else if (target.sftp_private_key) {
      connectConfig.privateKey = target.sftp_private_key
    }

    client.on('ready', () => {
      client.sftp((err: Error | undefined, sftp: SFTPWrapper) => {
        if (err) {
          client.end()
          reject(err)
          return
        }
        const readStream = sftp.createReadStream(filePath)
        readStream.on('error', (err: Error) => {
          client.end()
          reject(err)
        })
        readStream.on('end', () => {
          client.end()
        })
        readStream.pipe(passThrough)
        resolve(passThrough)
      })
    })

    client.on('error', (err: Error) => {
      reject(err)
    })

    client.connect(connectConfig)
  })
}

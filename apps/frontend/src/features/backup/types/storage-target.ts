interface StorageTargetBase {
  id: number
  name: string
  status: 'active' | 'inactive'
  description: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface S3StorageTarget extends StorageTargetBase {
  type: 's3'
  s3Endpoint: string
  s3PublicEndpoint?: string | null
  s3Region: string | null
  s3Bucket: string
  s3AccessKey?: string
  s3SecretKey?: string
  s3Path: string | null
}

export interface LocalStorageTarget extends StorageTargetBase {
  type: 'local'
  localPath: string
}

export interface SFTPStorageTarget extends StorageTargetBase {
  type: 'sftp'
  sftpHost: string
  sftpPort: number
  sftpUsername: string
  sftpPrivateKey?: string
  sftpPassword?: string
  sftpPath: string
}

export type StorageTarget = S3StorageTarget | LocalStorageTarget | SFTPStorageTarget

export interface StorageTargetResponse {
  id: number
  name: string
  type: 's3' | 'local' | 'sftp'
  status: 'active' | 'inactive'
  description: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null

  // S3
  s3_endpoint: string | null
  s3_public_endpoint?: string | null
  s3_region: string | null
  s3_bucket: string | null
  s3_access_key?: string | null
  s3_secret_key?: string | null
  s3_path: string | null

  // Local
  local_path: string | null

  // SFTP
  sftp_host: string | null
  sftp_port: number | null
  sftp_username: string | null
  sftp_private_key?: string | null
  sftp_password?: string | null
  sftp_path: string | null
}

export function mapStorageTargetResponse(target: StorageTargetResponse): StorageTarget {
  const base = {
    id: target.id,
    name: target.name,
    status: target.status,
    description: target.description,
    createdAt: target.created_at,
    updatedAt: target.updated_at,
    deletedAt: target.deleted_at,
  }

  switch (target.type) {
    case 's3':
      if (!target.s3_endpoint) {
        throw new Error('Invalid S3 target: missing s3_endpoint')
      }
      if (!target.s3_bucket) {
        throw new Error('Invalid S3 target: missing s3_bucket')
      }
      return {
        ...base,
        type: 's3',
        s3Endpoint: target.s3_endpoint,
        s3PublicEndpoint: target.s3_public_endpoint ?? null,
        s3Region: target.s3_region,
        s3Bucket: target.s3_bucket,
        s3AccessKey: target.s3_access_key ?? undefined,
        s3SecretKey: target.s3_secret_key ?? undefined,
        s3Path: target.s3_path,
      }
    case 'local':
      if (!target.local_path) {
        throw new Error('Invalid local target: missing local_path')
      }
      return {
        ...base,
        type: 'local',
        localPath: target.local_path,
      }
    case 'sftp':
      if (!target.sftp_host) {
        throw new Error('Invalid SFTP target: missing sftp_host')
      }
      if (!target.sftp_username) {
        throw new Error('Invalid SFTP target: missing sftp_username')
      }
      if (target.sftp_port === null) {
        throw new Error('Invalid SFTP target: missing sftp_port')
      }
      if (!target.sftp_path) {
        throw new Error('Invalid SFTP target: missing sftp_path')
      }
      return {
        ...base,
        type: 'sftp',
        sftpHost: target.sftp_host,
        sftpPort: target.sftp_port,
        sftpUsername: target.sftp_username,
        sftpPrivateKey: target.sftp_private_key ?? undefined,
        sftpPassword: target.sftp_password ?? undefined,
        sftpPath: target.sftp_path,
      }
  }
}

export interface StorageTargetInput {
  name: string
  type: 'local' | 's3' | 'sftp'
  status: 'active' | 'inactive'
  description?: string
  localPath?: string
  // S3
  s3Endpoint?: string
  s3PublicEndpoint?: string
  s3Region?: string
  s3Bucket?: string
  s3AccessKey?: string
  s3SecretKey?: string
  s3Path?: string
  // SFTP
  sftpHost?: string
  sftpPort?: number
  sftpUsername?: string
  sftpPrivateKey?: string
  sftpPassword?: string
  sftpPath?: string
}

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { DeepKeys } from '@tanstack/react-form'
import type { S3StorageTarget, LocalStorageTarget, SFTPStorageTarget } from '@/types'

export interface StorageTargetFormData {
  name: string
  description: string
  status: 'active' | 'inactive'
  type: 'local' | 's3' | 'sftp'
  localPath: string
  s3Endpoint: string
  s3PublicEndpoint: string
  s3Region: string
  s3Bucket: string
  s3AccessKey: string
  s3SecretKey: string
  s3Path: string
  sftpHost: string
  sftpPort: string | number
  sftpUsername: string
  sftpPrivateKey: string
  sftpPassword: string
  sftpPath: string
}

export type FieldComponentProp = <TName extends DeepKeys<StorageTargetFormData>>(props: {
  name: TName
  children: (field: any) => React.ReactNode
}) => any

interface BaseFieldProps {
  Field: FieldComponentProp
  serverFieldErrors: Record<string, string[]>
  clearServerError: (fieldName: string) => void
  mode: 'create' | 'edit'
}

export interface S3FieldsProps extends BaseFieldProps {
  target?: S3StorageTarget
}

export interface LocalFieldsProps extends BaseFieldProps {
  target?: LocalStorageTarget
}

export interface SFTPFieldsProps extends BaseFieldProps {
  target?: SFTPStorageTarget
}

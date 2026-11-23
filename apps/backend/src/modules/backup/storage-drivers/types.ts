import type { Readable } from 'node:stream'

export type TestResult = { success: true; message: string } | { success: false; error: string }

export interface FileStats {
  size: number
  sha256?: string
  etag?: string
}

export interface StatOptions {
  computeSha256?: boolean
}

export interface FileStreamResult {
  stream: Readable
  contentType?: string
  contentLength?: number
}

export interface StorageDriver {
  test(): Promise<TestResult>
  stat(filePath: string, options?: StatOptions): Promise<FileStats>
  openStream(filePath: string): Promise<FileStreamResult>
}

export class StorageArtifactNotFoundError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'StorageArtifactNotFoundError'
  }
}

export class StorageInfrastructureError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'StorageInfrastructureError'
  }
}

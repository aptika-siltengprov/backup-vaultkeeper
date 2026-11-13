import type { Readable } from 'node:stream'

export type TestResult = { success: true; message: string } | { success: false; error: string }

export interface FileStats {
  size: number
}

export interface FileStreamResult {
  stream: Readable
  contentType?: string
  contentLength?: number
}

export interface StorageDriver {
  test(): Promise<TestResult>
  stat(filePath: string): Promise<FileStats>
  openStream(filePath: string): Promise<FileStreamResult>
}

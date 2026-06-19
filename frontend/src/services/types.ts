import type { App, StorageTarget } from '@/types'

export interface AppSuccess {
  success: true
  data: App
}

export interface AppError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type AppResult = AppSuccess | AppError

export interface RevokeAppKeySuccess {
  success: true
  data: { message: string }
}

export interface RevokeAppKeyError {
  success: false
  error: string
}

export type RevokeAppKeyResult = RevokeAppKeySuccess | RevokeAppKeyError

export interface StorageTargetSuccess {
  success: true
  data: StorageTarget
}

export interface StorageTargetError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type StorageTargetResult = StorageTargetSuccess | StorageTargetError

export interface TestConnectionSuccess {
  success: true
  message: string
}

export interface TestConnectionError {
  success: false
  error: string
}

export type TestConnectionResult = TestConnectionSuccess | TestConnectionError

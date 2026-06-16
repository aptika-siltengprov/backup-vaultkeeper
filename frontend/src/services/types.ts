import type { App } from '@/types'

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

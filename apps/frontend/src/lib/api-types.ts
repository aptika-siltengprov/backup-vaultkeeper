export interface MutationSuccess<T> {
  success: true
  data: T
}

export interface MutationError {
  success: false
  error: string
  fieldErrors?: Record<string, string[]>
}

export type MutationResult<T> = MutationSuccess<T> | MutationError

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }

export type VoidResult = { success: true } | { success: false; error: string }

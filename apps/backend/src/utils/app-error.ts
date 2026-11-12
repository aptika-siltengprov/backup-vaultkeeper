export class AppError extends Error {
  public readonly statusCode: number
  public readonly isOperational: boolean
  public readonly fieldErrors?: Record<string, string[]>
  public readonly details?: Record<string, unknown>

  constructor(
    message: string,
    statusCode: number = 500,
    isOperational: boolean = true,
    fieldErrors?: Record<string, string[]>,
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.statusCode = statusCode
    this.isOperational = isOperational
    this.fieldErrors = fieldErrors
    this.details = details
    Object.setPrototypeOf(this, AppError.prototype)
  }
}

export class AppError extends Error {
  public readonly statusCode: number
  public readonly isOperational: boolean
  public readonly fieldErrors?: Record<string, string[]>

  constructor(
    message: string,
    statusCode: number = 500,
    isOperational: boolean = true,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message)
    this.statusCode = statusCode
    this.isOperational = isOperational
    this.fieldErrors = fieldErrors
    Object.setPrototypeOf(this, AppError.prototype)
  }
}

export const ERROR_CODES = [
  'invalid_link',
  'not_found',
  'blocked',
  'age_restricted',
  'live',
  'protected',
  'no_match',
  'upstream',
  'codec',
  'storage',
  'network',
  'unreadable',
  'password',
  'old_password',
  'memory',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export class AppError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, options?: ErrorOptions) {
    super(code, options)
    this.name = 'AppError'
    this.code = code
  }
}

export const isErrorCode = (value: unknown): value is ErrorCode => ERROR_CODES.includes(value as ErrorCode)

const STATUS: Partial<Record<ErrorCode, number>> = { invalid_link: 400, not_found: 404, no_match: 404, blocked: 503 }

export const statusOf = (code: ErrorCode): number => STATUS[code] ?? 502

export const toErrorCode = (error: unknown): ErrorCode => (error instanceof AppError ? error.code : 'upstream')

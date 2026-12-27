/** Application error with a stable machine-readable code and HTTP status. */

export type AppErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INVALID_EMBED_URL'
  | 'UPSTREAM_ERROR'
  | 'INTERNAL';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message = 'Bad request'): AppError =>
  new AppError(400, 'BAD_REQUEST', message);

export const unauthorized = (message = 'Authentication required'): AppError =>
  new AppError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'Forbidden'): AppError =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = 'Not found'): AppError =>
  new AppError(404, 'NOT_FOUND', message);

export const conflict = (message = 'Conflict'): AppError =>
  new AppError(409, 'CONFLICT', message);

export const upstreamError = (message = 'Upstream service error'): AppError =>
  new AppError(502, 'UPSTREAM_ERROR', message);

/** True when the thrown error is a SQLite/D1 unique-constraint violation. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error && /UNIQUE constraint failed/i.test(error.message)
  );
}

/**
 * API errors with a stable code.
 *
 * `message` is what the user sees and stays generic on login, so it never
 * reveals whether an account exists. `explain` is a teaching aid for this POC.
 * Unexpected errors are logged server-side and answered with a bare 500.
 */
import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorBody, ApiErrorCode } from '@poc/shared';
import { SERVED_BY_HEADER } from '@poc/shared';
import { config } from '../config.ts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly explain?: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static unauthenticated(explain?: string): ApiError {
    return new ApiError(401, 'unauthenticated', 'No hay una sesion activa.', explain);
  }

  static forbidden(explain?: string): ApiError {
    return new ApiError(403, 'forbidden', 'No tenes permiso para esta accion.', explain);
  }

  static validation(message: string): ApiError {
    return new ApiError(400, 'validation_error', message);
  }

  static notFound(message = 'No encontrado.'): ApiError {
    return new ApiError(404, 'not_found', message);
  }
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  res.setHeader(SERVED_BY_HEADER, config.instanceId);

  if (error instanceof ApiError) {
    const body: ApiErrorBody = {
      error: error.code,
      message: error.message,
      explain: error.explain,
      retryAfter: error.retryAfter,
    };
    if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
    res.status(error.status).json(body);
    return;
  }

  console.error('[error]', error);
  res.status(500).json({ error: 'internal_error', message: 'Ocurrio un error inesperado.' } satisfies ApiErrorBody);
}

/** Routes rejected promises into `errorHandler`. */
export function asyncHandler<T extends Request>(
  fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req as T, res, next).catch(next);
  };
}

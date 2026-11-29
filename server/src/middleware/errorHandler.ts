import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';

export interface ApiError extends Error {
  statusCode?: number;
  errors?: Record<string, string[]>;
}

/** Populated by requestId(); used to tie a user's report to a log line. */
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id?: string;
    }
  }
}

/**
 * A place for an external error reporter to plug in.
 *
 * Left as a hook rather than wiring a specific service, because every option
 * needs an account and a DSN this repository should not carry. Register one at
 * startup — `setErrorReporter((e, ctx) => Sentry.captureException(e, { extra: ctx }))`
 * — and everything below starts reporting without further changes.
 */
type ErrorReporter = (error: Error, context: Record<string, unknown>) => void;

let reporter: ErrorReporter | null = null;

export function setErrorReporter(fn: ErrorReporter | null) {
  reporter = fn;
}

/** Tag every request so a log line and a user's screenshot can be matched up. */
export const requestId = (req: Request, res: Response, next: NextFunction) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
};

/**
 * Final error handler.
 *
 * Previously this returned the error to the client and recorded it nowhere, so
 * a 500 in production left no trace at all — the only way to learn about one was
 * a user mentioning it.
 *
 * Client errors are not logged as failures: a 401 or a validation 400 is the
 * system working, and burying real faults under thousands of them is how error
 * logs stop being read. Request bodies are never logged, because they carry
 * passwords, salaries and reset tokens.
 *
 * Express identifies an error handler by its four parameters, so `next` stays
 * even though it is unused.
 */
export const errorHandler = (
  err: ApiError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';

  const context = {
    requestId: req.id,
    method: req.method,
    path: req.originalUrl.split('?')[0],
    statusCode,
    userId: (req as any).userId,
    companyId: (req as any).companyId,
  };

  if (statusCode >= 500) {
    console.error('[error]', JSON.stringify(context), err.stack ?? message);
    try {
      reporter?.(err, context);
    } catch (reportingError) {
      // A broken reporter must never turn one failed request into two.
      console.error('[error] reporter threw', reportingError);
    }
  } else if (statusCode >= 400 && process.env.NODE_ENV === 'development') {
    console.warn('[warn]', JSON.stringify({ ...context, message }));
  }

  res.status(statusCode).json({
    message,
    errors: err.errors,
    // The request id goes to the client too, so a user reporting "it failed"
    // can hand over the one string that finds the log line.
    requestId: req.id,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

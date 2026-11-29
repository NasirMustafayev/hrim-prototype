import rateLimit, { Options } from 'express-rate-limit';

/**
 * Rate limits for the endpoints that accept credentials or create records for
 * anonymous callers. Without these, every password field in the product —
 * company login, the owner admin portal, and the employee clock app — could be
 * guessed at whatever rate the network allows.
 *
 * Counting is per IP and in-process. Behind a single Railway instance that is
 * enough; if the app is ever scaled to more than one instance these become
 * per-instance and want a shared store.
 */

const MINUTE = 60 * 1000;

/**
 * Counting is disabled under NODE_ENV=test.
 *
 * The integration suite signs in repeatedly from one address and would spend
 * most of its run blocked by the login limiter. The limits themselves are still
 * exercised — rate-limit.test.ts builds its own limiter rather than trusting
 * this switch — so turning them off here does not leave them untested.
 */
const DISABLE_LIMITS = process.env.NODE_ENV === 'test';

function limiter(options: Partial<Options> & Pick<Options, 'windowMs' | 'limit'>) {
  return rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a moment and try again.' },
    ...options,
    skip: () => DISABLE_LIMITS,
  });
}

/**
 * Company user login and registration.
 * Successful logins do not count, so a person working normally is never blocked.
 */
export const authLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
});

/**
 * The owner admin portal: one shared password that grants access to every
 * company in the system, so it gets the tightest budget.
 */
export const adminLoginLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 5,
});

/**
 * Employee clock credentials. A shared wall-mounted device means several
 * employees can legitimately clock in from one IP within a few minutes, so the
 * budget is larger than for login — but failures still accumulate.
 */
export const clockLimiter = limiter({
  windowMs: 5 * MINUTE,
  limit: 30,
  skipSuccessfulRequests: true,
});

/** Public job applications: anonymous writes that also accept a file upload. */
export const applicationLimiter = limiter({
  windowMs: 60 * MINUTE,
  limit: 10,
});

/** Backstop for everything else under /api. */
export const apiLimiter = limiter({
  windowMs: MINUTE,
  limit: 300,
});

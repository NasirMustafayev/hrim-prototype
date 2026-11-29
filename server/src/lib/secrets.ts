/**
 * Centralised secret loading.
 *
 * Every secret is read once, at startup, and the process refuses to boot if one
 * is missing. Previously each call site had its own `process.env.X || 'some-default'`
 * fallback, which meant a misconfigured deploy would silently sign tokens with a
 * string that is published in this repository.
 *
 * `dotenv/config` is imported here, before anything reads process.env. Module
 * imports are evaluated before the importing module's body, so index.ts calling
 * dotenv.config() partway down the file was too late for any module that read a
 * secret at import time.
 */
import 'dotenv/config';
import { createHmac } from 'node:crypto';

function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `[config] ${name} is not set. Refusing to start.\n` +
        `         Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
    );
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() ? value : undefined;
}

/** Signs the session tokens issued to company users. */
export const JWT_SECRET = required('JWT_SECRET');

/**
 * Signs owner admin-portal tokens. Deliberately separate from JWT_SECRET: the
 * admin portal can delete any company, so a leak of the user-token secret must
 * not also grant admin. There is no fallback to JWT_SECRET on purpose.
 */
export const ADMIN_JWT_SECRET = required('ADMIN_JWT_SECRET');

/** SHA-256 hex digest of the owner admin-portal password. */
export const ADMIN_PASSWORD_SHA256 = optional('ADMIN_PASSWORD_SHA256');

/**
 * Signs the clock-app device tokens handed to employees.
 *
 * Derived from JWT_SECRET rather than configured separately, so there is no new
 * variable to set — but it is a *different* key, which is the point: an employee
 * clock token must not verify as a company-user session token. If it did, the
 * companyId it carries would satisfy authenticateToken and open the very
 * endpoints (the full employee list, salaries) that the clock app must not see.
 */
export const CLOCK_TOKEN_SECRET = createHmac('sha256', JWT_SECRET)
  .update('hrim:clock-token:v1')
  .digest('base64');

/**
 * Outbound mail. Optional on purpose: with no SMTP host configured the mailer
 * logs to the console instead of sending, so development and tests do not need a
 * mail provider and a misconfigured deploy fails visibly rather than silently
 * dropping password-reset links.
 */
export const SMTP_HOST = optional('SMTP_HOST');
export const SMTP_PORT = Number(optional('SMTP_PORT') ?? 587);
export const SMTP_USER = optional('SMTP_USER');
export const SMTP_PASS = optional('SMTP_PASS');
export const SMTP_SECURE = optional('SMTP_SECURE') === 'true';
export const MAIL_FROM = optional('MAIL_FROM') ?? 'HRim <no-reply@hrim.app>';

/** Public origin, used to build links in emails. */
export const APP_URL = (optional('APP_URL') ?? optional('RENDER_EXTERNAL_URL') ?? 'http://localhost:8080').replace(/\/+$/, '');

/** Where upgrade requests and other operator notifications are sent. */
export const OPERATOR_EMAIL = optional('OPERATOR_EMAIL');

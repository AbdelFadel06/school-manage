import type { CookieOptions, Response } from 'express';
import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from './auth.types.js';

const options = (): CookieOptions => ({
  httpOnly: true, // illisible par JavaScript : protège contre le vol par script
  sameSite: 'strict', // protège contre les requêtes forgées depuis un autre site
  secure: process.env.NODE_ENV === 'production',
  path: '/api',
});

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...options(), maxAge: SESSION_MAX_AGE_MS });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, options());
}
